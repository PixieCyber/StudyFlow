import { z } from 'zod'
import { nomesEntidades, type NomeEntidade } from './entities'

/**
 * Protocolo de sincronização entre o aparelho e a Lambda (uma única rota: POST /sync).
 *
 * - O aparelho manda as operações da fila (`outbox`) e/ou pede mudanças a partir de um `cursor`.
 * - `version` só é decidida pelo servidor: quem grava precisa informar a `baseVersion` que conhecia.
 *   Se ela não for a versão atual do servidor, a operação NÃO é aplicada e volta como `conflito`.
 * - `opId` torna o reenvio seguro: repetir uma operação já aplicada devolve `duplicado`, sem gravar de novo.
 */

export const LIMITE_OPERACOES = 10
export const LIMITE_MUDANCAS = 100
/** Limite do tamanho de um registro (JSON) aceito pelo servidor. */
export const LIMITE_BYTES_REGISTRO = 100_000

export const operacaoSchema = z.object({
  opId: z.uuid(),
  entity: z.enum(nomesEntidades as [NomeEntidade, ...NomeEntidade[]]),
  recordId: z.uuid(),
  op: z.enum(['upsert', 'delete']),
  baseVersion: z.number().int().min(0),
  payload: z.record(z.string(), z.unknown()),
})
export type OperacaoSync = z.infer<typeof operacaoSchema>

export const requisicaoSyncSchema = z.object({
  deviceId: z.uuid(),
  /** Sem `cursor`, o servidor não devolve mudanças (só processa as operações). */
  cursor: z.number().int().min(0).optional(),
  operacoes: z.array(operacaoSchema).max(LIMITE_OPERACOES),
})
export type RequisicaoSync = z.infer<typeof requisicaoSyncSchema>

/** Registro como guardado no servidor. `registro` inclui os campos do envelope (com `version` do servidor). */
export interface RegistroRemoto {
  entity: NomeEntidade
  id: string
  version: number
  /** Ordem de gravação no servidor (microssegundos); base do `cursor`. */
  seq: number
  registro: Record<string, unknown>
}

export type StatusOperacao = 'aplicado' | 'duplicado' | 'conflito' | 'invalido'

export interface ResultadoOperacao {
  opId: string
  status: StatusOperacao
  /** Versão do servidor após a operação (aplicado/duplicado). */
  version?: number
  /** Versão que está no servidor (conflito). */
  servidor?: RegistroRemoto
  motivo?: string
}

export interface RespostaSync {
  resultados: ResultadoOperacao[]
  mudancas?: RegistroRemoto[]
  cursor?: number
  temMais?: boolean
}
