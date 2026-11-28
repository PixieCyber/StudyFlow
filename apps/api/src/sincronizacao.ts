import { entidades, envelopeSchema, LIMITE_BYTES_REGISTRO, LIMITE_MUDANCAS, type OperacaoSync, type RegistroRemoto, type RequisicaoSync, type RespostaSync, type ResultadoOperacao } from '@studyflow/shared'
import type { Armazem, RegistroArmazenado } from './armazem'

const paraRemoto = (r: RegistroArmazenado): RegistroRemoto => ({ entity: r.entity, id: r.id, version: r.version, seq: r.seq, registro: r.registro })

/**
 * Valida a operação e monta o registro que será gravado.
 * Devolve `motivo` (texto genérico, sem detalhes internos) quando algo está errado.
 */
export function prepararRegistro(op: OperacaoSync): { registro: Record<string, unknown> } | { motivo: string } {
  const p = op.payload
  if (p.id !== op.recordId) return { motivo: 'id_diferente' }
  if (op.op === 'delete' && (p.deletedAt === null || p.deletedAt === undefined)) return { motivo: 'exclusao_sem_data' }
  if (op.op === 'upsert' && p.deletedAt !== null && p.deletedAt !== undefined) return { motivo: 'upsert_com_exclusao' }
  const env = envelopeSchema.safeParse({ ...p, deletedAt: p.deletedAt ?? null, version: op.baseVersion })
  if (!env.success) return { motivo: 'envelope_invalido' }
  // Defesa em profundidade: nomes como "constructor" ou "__proto__" não podem virar esquema.
  if (!Object.hasOwn(entidades, op.entity)) return { motivo: 'entidade_desconhecida' }
  const dados = entidades[op.entity].safeParse(p)
  if (!dados.success) return { motivo: 'dados_invalidos' }
  const { id, createdAt, updatedAt, deletedAt, deviceId } = env.data
  const registro = { ...(dados.data as Record<string, unknown>), id, createdAt, updatedAt, deletedAt, deviceId }
  if (JSON.stringify(registro).length > LIMITE_BYTES_REGISTRO) return { motivo: 'registro_grande_demais' }
  return { registro }
}

/**
 * Processa uma requisição de sincronização para a usuária `userId` (vinda do token).
 * As operações são aplicadas na ordem; cada uma é independente (uma recusada não cancela as outras).
 */
export async function processarSync(userId: string, req: RequisicaoSync, armazem: Armazem, agoraMs: number): Promise<RespostaSync> {
  const resultados: ResultadoOperacao[] = []
  let contador = 0
  for (const op of req.operacoes) {
    const preparado = prepararRegistro(op)
    if ('motivo' in preparado) {
      resultados.push({ opId: op.opId, status: 'invalido', motivo: preparado.motivo })
      continue
    }
    // Microssegundos: dentro de uma mesma requisição cada gravação recebe um `seq` diferente.
    const seq = agoraMs * 1000 + contador++
    const r = await armazem.gravar(userId, { entity: op.entity, id: op.recordId, baseVersion: op.baseVersion, opId: op.opId, registro: preparado.registro, seq })
    if (r.status === 'conflito') resultados.push({ opId: op.opId, status: 'conflito', servidor: paraRemoto(r.atual) })
    else resultados.push({ opId: op.opId, status: r.status, version: r.atual.version })
  }

  const resposta: RespostaSync = { resultados }
  if (req.cursor !== undefined) {
    const { itens, temMais } = await armazem.listarDesde(userId, req.cursor, LIMITE_MUDANCAS)
    resposta.mudancas = itens.map(paraRemoto)
    resposta.cursor = itens.length ? itens[itens.length - 1].seq : req.cursor
    resposta.temMais = temMais
  }
  return resposta
}
