import type { DadosEntidade, Envelope, EstadoSync, NomeEntidade } from '@studyflow/shared'

/** Registro como guardado no IndexedDB: dados + envelope + estado de sincronização (só local). */
export type RegistroLocal<N extends NomeEntidade = NomeEntidade> = DadosEntidade<N> &
  Envelope & { syncState: EstadoSync }

/** Versão sem tipagem por entidade, usada nas operações genéricas internas. */
export type RegistroGenerico = Envelope & { syncState: EstadoSync } & Record<string, unknown>

export interface EntradaOutbox {
  /** Identifica a operação; o servidor usa para não aplicar a mesma operação duas vezes. */
  opId: string
  entity: NomeEntidade
  recordId: string
  op: 'upsert' | 'delete'
  /** Versão do servidor que este aparelho conhecia quando começou a editar. */
  baseVersion: number
  /** Cópia do registro (sem syncState) no momento da última alteração. */
  payload: Record<string, unknown>
  attempts: number
  nextAttemptAt: number
  lastError: string | null
  createdAt: string
}

export interface Conflito {
  /** `${entity}:${recordId}` */
  id: string
  entity: NomeEntidade
  recordId: string
  local: Record<string, unknown>
  remote: Record<string, unknown>
  detectedAt: string
}

export interface ItemMeta {
  chave: string
  valor: unknown
}
