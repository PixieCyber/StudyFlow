import type { StudyFlowDB } from '@/database/db'
import { tabelaDe } from '@/database/operacoes'
import type { Conflito, RegistroGenerico } from '@/database/types'
import { novoUuid } from '@/utils/uuid'

const CONTROLE = new Set(['id', 'createdAt', 'updatedAt', 'version', 'deletedAt', 'deviceId', 'syncState'])

export interface Diferenca {
  campo: string
  local: unknown
  remoto: unknown
}

/** Campos de conteúdo que diferem entre a sua versão e a do servidor (o envelope é ignorado). */
export function diferencas(c: Pick<Conflito, 'local' | 'remote'>): Diferenca[] {
  const campos = new Set([...Object.keys(c.local), ...Object.keys(c.remote)].filter((k) => !CONTROLE.has(k)))
  const saida: Diferenca[] = []
  for (const campo of [...campos].sort()) {
    if (JSON.stringify(c.local[campo] ?? null) !== JSON.stringify(c.remote[campo] ?? null)) saida.push({ campo, local: c.local[campo], remoto: c.remote[campo] })
  }
  const l = c.local.deletedAt ?? null
  const r = c.remote.deletedAt ?? null
  if ((l === null) !== (r === null)) saida.push({ campo: 'excluído', local: l !== null, remoto: r !== null })
  return saida
}

/** Descarta a sua alteração e passa a usar o que está no servidor. */
export async function usarServidor(db: StudyFlowDB, id: string): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const c = await db.conflicts.get(id)
    if (!c) return
    const tabela = tabelaDe(db, c.entity)
    await tabela.put({ ...(c.remote as RegistroGenerico), syncState: 'synced' })
    const pend = await db.outbox.where('[entity+recordId]').equals([c.entity, c.recordId]).first()
    if (pend) await db.outbox.delete(pend.opId)
    await db.conflicts.delete(id)
  })
}

/** Mantém a sua versão: ela será enviada de novo, agora partindo da versão atual do servidor. */
export async function manterMinha(db: StudyFlowDB, id: string): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const c = await db.conflicts.get(id)
    if (!c) return
    const tabela = tabelaDe(db, c.entity)
    const versaoServidor = Number((c.remote as { version?: number }).version ?? 0)
    const local = await tabela.get(c.recordId)
    if (local) await tabela.put({ ...local, version: versaoServidor, syncState: 'pending' })
    const pend = await db.outbox.where('[entity+recordId]').equals([c.entity, c.recordId]).first()
    if (pend) await db.outbox.update(pend.opId, { baseVersion: versaoServidor, attempts: 0, nextAttemptAt: 0, lastError: null })
    else if (local) {
      const { syncState: _s, ...payload } = local
      await db.outbox.add({ opId: novoUuid(), entity: c.entity, recordId: c.recordId, op: local.deletedAt ? 'delete' : 'upsert', baseVersion: versaoServidor, payload, attempts: 0, nextAttemptAt: 0, lastError: null, createdAt: new Date().toISOString() })
    }
    await db.conflicts.delete(id)
  })
}
