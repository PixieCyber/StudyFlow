import type { Table } from 'dexie'
import { entidades, type NomeEntidade } from '@studyflow/shared'
import { agoraISO } from '@/utils/clock'
import { novoUuid } from '@/utils/uuid'
import type { StudyFlowDB } from './db'
import type { EntradaOutbox, RegistroGenerico } from './types'

const CHAVES_CONTROLE = ['id', 'createdAt', 'updatedAt', 'version', 'deletedAt', 'deviceId', 'syncState'] as const

/** Remove o envelope e o estado de sincronização, deixando só os dados da entidade. */
export function extrairDados(registro: RegistroGenerico): Record<string, unknown> {
  const dados: Record<string, unknown> = { ...registro }
  for (const chave of CHAVES_CONTROLE) delete dados[chave]
  return dados
}

function paraEnvio(registro: RegistroGenerico): Record<string, unknown> {
  const copia: Record<string, unknown> = { ...registro }
  delete copia.syncState
  return copia
}

/** Identificador deste aparelho, gerado uma vez e mantido no IndexedDB. */
export async function obterDeviceId(db: StudyFlowDB): Promise<string> {
  const atual = await db.metadados.get('deviceId')
  if (typeof atual?.valor === 'string') return atual.valor
  const novo = novoUuid()
  await db.metadados.put({ chave: 'deviceId', valor: novo })
  return novo
}

export function tabelaDe(db: StudyFlowDB, nome: NomeEntidade): Table<RegistroGenerico, string> {
  return db.table<RegistroGenerico, string>(nome)
}

/**
 * Guarda a alteração na fila de sincronização (uma entrada por registro).
 * Se já havia uma entrada pendente, ela é substituída por uma nova `opId` que preserva a `baseVersion`
 * original: assim várias edições offline viram uma só, sem perder a versão em que tudo começou.
 */
async function enfileirar(
  db: StudyFlowDB,
  entity: NomeEntidade,
  registro: RegistroGenerico,
  op: EntradaOutbox['op'],
  baseVersion: number,
): Promise<void> {
  const anterior = await db.outbox.where('[entity+recordId]').equals([entity, registro.id]).first()
  if (anterior) await db.outbox.delete(anterior.opId)
  await db.outbox.add({
    opId: novoUuid(),
    entity,
    recordId: registro.id,
    op,
    baseVersion: anterior ? anterior.baseVersion : baseVersion,
    payload: paraEnvio(registro),
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
    createdAt: anterior ? anterior.createdAt : agoraISO(),
  })
}

/** Devem ser chamadas dentro de uma transação que inclua a tabela da entidade, `outbox` e `meta`. */
export async function criarNaTransacao(
  db: StudyFlowDB,
  nome: NomeEntidade,
  entrada: unknown,
  id?: string,
): Promise<RegistroGenerico> {
  const dados = entidades[nome].parse(entrada) as Record<string, unknown>
  const agora = agoraISO()
  const registro: RegistroGenerico = {
    ...dados,
    id: id ?? novoUuid(),
    createdAt: agora,
    updatedAt: agora,
    version: 0,
    deletedAt: null,
    deviceId: await obterDeviceId(db),
    syncState: 'pending',
  }
  await tabelaDe(db, nome).add(registro)
  await enfileirar(db, nome, registro, 'upsert', 0)
  return registro
}

export async function atualizarNaTransacao(
  db: StudyFlowDB,
  nome: NomeEntidade,
  id: string,
  alteracoes: Record<string, unknown>,
): Promise<RegistroGenerico> {
  const atual = await tabelaDe(db, nome).get(id)
  if (!atual || atual.deletedAt) throw new Error(`Registro não encontrado: ${nome} ${id}`)
  const dados = entidades[nome].parse({ ...extrairDados(atual), ...alteracoes }) as Record<string, unknown>
  const registro: RegistroGenerico = {
    ...dados,
    id: atual.id,
    createdAt: atual.createdAt,
    updatedAt: agoraISO(),
    version: atual.version,
    deletedAt: null,
    deviceId: await obterDeviceId(db),
    syncState: 'pending',
  }
  await tabelaDe(db, nome).put(registro)
  await enfileirar(db, nome, registro, 'upsert', atual.version)
  return registro
}

/**
 * Exclusão lógica (tombstone): o registro some das telas, mas continua no banco para que a exclusão
 * seja sincronizada e o registro não reapareça em outro aparelho.
 * Exceção: um registro criado offline que nunca chegou ao servidor é apagado de verdade.
 */
export async function removerNaTransacao(db: StudyFlowDB, nome: NomeEntidade, id: string): Promise<void> {
  const atual = await tabelaDe(db, nome).get(id)
  if (!atual || atual.deletedAt) return
  if (atual.version === 0) {
    await tabelaDe(db, nome).delete(id)
    const pendente = await db.outbox.where('[entity+recordId]').equals([nome, id]).first()
    if (pendente) await db.outbox.delete(pendente.opId)
    return
  }
  const agora = agoraISO()
  const registro: RegistroGenerico = {
    ...atual,
    deletedAt: agora,
    updatedAt: agora,
    deviceId: await obterDeviceId(db),
    syncState: 'pending',
  }
  await tabelaDe(db, nome).put(registro)
  await enfileirar(db, nome, registro, 'delete', atual.version)
}

/**
 * Restauração de backup: grava um registro já existente (com id e datas originais) como pendente de envio.
 * Se `existente` for informado, substitui o registro local mantendo a versão do servidor conhecida.
 * Dentro de uma transação que inclua a tabela, `outbox` e `meta`.
 */
export async function restaurarNaTransacao(
  db: StudyFlowDB,
  nome: NomeEntidade,
  restaurado: { id: string; createdAt: string; updatedAt: string; dados: Record<string, unknown> },
  existente?: RegistroGenerico,
): Promise<void> {
  const registro: RegistroGenerico = {
    ...restaurado.dados,
    id: restaurado.id,
    createdAt: existente?.createdAt ?? restaurado.createdAt,
    updatedAt: agoraISO(),
    version: existente?.version ?? 0,
    deletedAt: null,
    deviceId: await obterDeviceId(db),
    syncState: 'pending',
  }
  await tabelaDe(db, nome).put(registro)
  await enfileirar(db, nome, registro, 'upsert', existente?.version ?? 0)
}
