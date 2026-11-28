import { entidades, LIMITE_OPERACOES, type NomeEntidade, type RegistroRemoto, type ResultadoOperacao } from '@studyflow/shared'
import type { StudyFlowDB } from '@/database/db'
import { obterDeviceId, tabelaDe } from '@/database/operacoes'
import type { EntradaOutbox, RegistroGenerico } from '@/database/types'
import { novoUuid } from '@/utils/uuid'
import type { ChamarApi } from './api'

/**
 * Motor de sincronização: envia a fila (`outbox`) e depois busca as mudanças do servidor.
 * Regras que nunca mudam:
 *  - O banco local é a fonte da verdade da tela; a rede só complementa.
 *  - Nada é sobrescrito em silêncio: se a versão do servidor mudou, o registro vira CONFLITO e espera a escolha da usuária.
 *  - Uma falha (rede, servidor ocupado) deixa tudo como estava; a próxima rodada continua de onde parou.
 */

/** Folga ao reler o cursor, para não perder gravações simultâneas de outro aparelho (microssegundos = 10 s). */
export const SOBREPOSICAO_CURSOR = 10_000 * 1000
export const ESPERA_REGISTRO_INVALIDO_MS = 6 * 60 * 60 * 1000

export interface ResumoSync {
  enviados: number
  recebidos: number
  conflitos: number
  invalidos: number
}

const chaveConflito = (entity: string, recordId: string) => `${entity}:${recordId}`

async function lerCursor(db: StudyFlowDB): Promise<number> {
  const v = (await db.metadados.get('syncCursor'))?.valor
  return typeof v === 'number' ? v : 0
}

// ------------------------------------------------------------------ envio

async function proximasOperacoes(db: StudyFlowDB, agora: number): Promise<EntradaOutbox[]> {
  const prontas = await db.outbox.where('nextAttemptAt').belowOrEqual(agora).sortBy('createdAt')
  const emConflito = new Set((await db.conflicts.toArray()).map((c) => c.id))
  return prontas.filter((e) => !emConflito.has(chaveConflito(e.entity, e.recordId))).slice(0, LIMITE_OPERACOES)
}

async function aplicarAplicado(db: StudyFlowDB, e: EntradaOutbox, version: number, agoraISO: string): Promise<void> {
  const tabela = tabelaDe(db, e.entity)
  await db.transaction('rw', tabela, db.outbox, async () => {
    const local = await tabela.get(e.recordId)
    const atual = await db.outbox.get(e.opId)
    if (atual) {
      // Nada mudou desde o envio: registro sincronizado.
      await db.outbox.delete(e.opId)
      if (local) await tabela.put({ ...local, version, syncState: 'synced' })
      else await tabela.put({ ...(e.payload as RegistroGenerico), version, syncState: 'synced' })
      return
    }
    const nova = await db.outbox.where('[entity+recordId]').equals([e.entity, e.recordId]).first()
    if (nova) {
      // A usuária editou de novo durante o envio: a edição nova parte da versão que o servidor acabou de criar.
      await db.outbox.update(nova.opId, { baseVersion: version })
      if (local) await tabela.put({ ...local, version })
    } else if (!local) {
      // Apagou de vez (registro que parecia nunca ter sido enviado) enquanto o envio estava em andamento:
      // o servidor já tem a versão viva, então registramos a exclusão para ela não "voltar".
      const lapide = { ...(e.payload as RegistroGenerico), version, deletedAt: agoraISO, updatedAt: agoraISO, syncState: 'pending' as const }
      await tabela.put(lapide)
      await db.outbox.add({ ...e, opId: novoUuid(), op: 'delete', baseVersion: version, payload: (({ syncState: _s, ...r }) => r)(lapide), attempts: 0, nextAttemptAt: 0, lastError: null })
    }
  })
}

async function registrarConflito(db: StudyFlowDB, e: EntradaOutbox, servidor: RegistroRemoto, agoraISO: string): Promise<void> {
  const tabela = tabelaDe(db, e.entity)
  await db.transaction('rw', tabela, db.conflicts, async () => {
    const local = await tabela.get(e.recordId)
    const { syncState: _s, ...doLocal } = (local ?? (e.payload as RegistroGenerico)) as RegistroGenerico
    await db.conflicts.put({ id: chaveConflito(e.entity, e.recordId), entity: e.entity, recordId: e.recordId, local: doLocal, remote: servidor.registro, detectedAt: agoraISO })
    if (local) await tabela.put({ ...local, syncState: 'conflict' })
  })
}

async function registrarInvalido(db: StudyFlowDB, e: EntradaOutbox, motivo: string, agora: number): Promise<void> {
  const tabela = tabelaDe(db, e.entity)
  await db.transaction('rw', tabela, db.outbox, async () => {
    await db.outbox.update(e.opId, { attempts: e.attempts + 1, lastError: motivo, nextAttemptAt: agora + ESPERA_REGISTRO_INVALIDO_MS })
    const local = await tabela.get(e.recordId)
    if (local) await tabela.put({ ...local, syncState: 'error' })
  })
}

async function enviar(db: StudyFlowDB, api: ChamarApi, deviceId: string, agora: () => number, resumo: ResumoSync): Promise<void> {
  for (let guarda = 0; guarda < 10_000; guarda++) {
    const lote = await proximasOperacoes(db, agora())
    if (!lote.length) return
    const resposta = await api({ deviceId, operacoes: lote.map((e) => ({ opId: e.opId, entity: e.entity, recordId: e.recordId, op: e.op, baseVersion: e.baseVersion, payload: e.payload })) })
    const porOp = new Map<string, ResultadoOperacao>(resposta.resultados.map((r) => [r.opId, r]))
    const iso = new Date(agora()).toISOString()
    for (const e of lote) {
      const r = porOp.get(e.opId)
      if (!r) {
        await db.outbox.update(e.opId, { attempts: e.attempts + 1, nextAttemptAt: agora() + 60_000, lastError: 'sem_resposta' })
      } else if (r.status === 'aplicado' || r.status === 'duplicado') {
        await aplicarAplicado(db, e, r.version!, iso)
        resumo.enviados++
      } else if (r.status === 'conflito' && r.servidor) {
        await registrarConflito(db, e, r.servidor, iso)
        resumo.conflitos++
      } else {
        await registrarInvalido(db, e, r.motivo ?? 'invalido', agora())
        resumo.invalidos++
      }
    }
  }
}

// ------------------------------------------------------------------ recebimento

/** Aplica um registro vindo do servidor. Devolve true se mudou algo no banco local. */
async function aplicarRemoto(db: StudyFlowDB, r: RegistroRemoto): Promise<boolean> {
  const esquema = entidades[r.entity as NomeEntidade]
  if (!esquema) return false
  const dados = esquema.safeParse(r.registro)
  if (!dados.success) return false // nunca grava no banco local algo que o app não saberia ler
  const { id, createdAt, updatedAt, deletedAt, deviceId } = r.registro as Record<string, any>
  const novo: RegistroGenerico = { ...(dados.data as Record<string, unknown>), id, createdAt, updatedAt, deletedAt: deletedAt ?? null, deviceId, version: r.version, syncState: 'synced' }
  const tabela = tabelaDe(db, r.entity)
  return db.transaction('rw', tabela, db.conflicts, async () => {
    const chave = chaveConflito(r.entity, r.id)
    const conflito = await db.conflicts.get(chave)
    if (conflito) {
      // Quem está em conflito não é tocado; só guardamos a versão mais nova do servidor para a escolha ser sobre ela.
      if (r.version > Number((conflito.remote as { version?: number }).version ?? 0)) await db.conflicts.update(chave, { remote: r.registro })
      return false
    }
    const local = await tabela.get(r.id)
    if (!local) {
      await tabela.put(novo)
      return true
    }
    // Registro com edição pendente: o envio decide (e detecta conflito). Registro já em dia: só avança se for mais novo.
    if (local.syncState !== 'synced' || r.version <= local.version) return false
    await tabela.put(novo)
    return true
  })
}

async function receber(db: StudyFlowDB, api: ChamarApi, deviceId: string, resumo: ResumoSync): Promise<void> {
  const base = await lerCursor(db)
  let cursor = Math.max(0, base - SOBREPOSICAO_CURSOR)
  for (let guarda = 0; guarda < 10_000; guarda++) {
    const resposta = await api({ deviceId, cursor, operacoes: [] })
    for (const r of resposta.mudancas ?? []) if (await aplicarRemoto(db, r)) resumo.recebidos++
    cursor = resposta.cursor ?? cursor
    if (!resposta.temMais) break
  }
  await db.metadados.put({ chave: 'syncCursor', valor: Math.max(base, cursor) })
}

/** Uma rodada completa: envia pendências, depois busca novidades. Erros de rede/servidor sobem para quem chamou. */
export async function sincronizar(db: StudyFlowDB, api: ChamarApi, agora: () => number = Date.now): Promise<ResumoSync> {
  const resumo: ResumoSync = { enviados: 0, recebidos: 0, conflitos: 0, invalidos: 0 }
  const deviceId = await obterDeviceId(db)
  await enviar(db, api, deviceId, agora, resumo)
  await receber(db, api, deviceId, resumo)
  await db.metadados.put({ chave: 'syncUltima', valor: new Date(agora()).toISOString() })
  return resumo
}
