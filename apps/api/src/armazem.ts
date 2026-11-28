import type { NomeEntidade, RegistroRemoto } from '@studyflow/shared'

/** O que fica guardado por registro (um item por entidade+id, por usuária). */
export interface RegistroArmazenado extends RegistroRemoto {
  lastOpId: string
}

export interface PedidoGravacao {
  entity: NomeEntidade
  id: string
  /** Versão que o aparelho conhecia. 0 = criar. */
  baseVersion: number
  opId: string
  registro: Record<string, unknown>
  seq: number
}

export type ResultadoGravacao =
  | { status: 'aplicado'; atual: RegistroArmazenado }
  | { status: 'duplicado'; atual: RegistroArmazenado }
  | { status: 'conflito'; atual: RegistroArmazenado }

/**
 * Onde os registros ficam. A regra de conflito mora aqui porque precisa ser atômica:
 * só grava se a versão atual for exatamente a `baseVersion` (travamento otimista).
 * `userId` vem SEMPRE do token validado, nunca do corpo da requisição.
 */
export interface Armazem {
  gravar(userId: string, pedido: PedidoGravacao): Promise<ResultadoGravacao>
  listarDesde(userId: string, cursor: number, limite: number): Promise<{ itens: RegistroArmazenado[]; temMais: boolean }>
}

/** Armazém em memória: usado nos testes e como referência do comportamento esperado do DynamoDB. */
export class ArmazemMemoria implements Armazem {
  readonly dados = new Map<string, RegistroArmazenado>()
  private chave = (u: string, e: string, id: string) => `${u}|${e}|${id}`

  async gravar(userId: string, p: PedidoGravacao): Promise<ResultadoGravacao> {
    const k = this.chave(userId, p.entity, p.id)
    const atual = this.dados.get(k)
    if (atual && atual.lastOpId === p.opId) return { status: 'duplicado', atual }
    const confere = atual ? atual.version === p.baseVersion : true
    // Sem registro no servidor, qualquer baseVersion cria (o servidor pode ter perdido o dado); com registro, tem que bater.
    if (!confere) return { status: 'conflito', atual: atual! }
    if (atual && p.baseVersion === 0) return { status: 'conflito', atual }
    const novo: RegistroArmazenado = { entity: p.entity, id: p.id, version: p.baseVersion + 1, seq: p.seq, lastOpId: p.opId, registro: { ...p.registro, version: p.baseVersion + 1 } }
    this.dados.set(k, novo)
    return { status: 'aplicado', atual: novo }
  }

  async listarDesde(userId: string, cursor: number, limite: number) {
    const todos = [...this.dados.entries()].filter(([k, r]) => k.startsWith(`${userId}|`) && r.seq > cursor).map(([, r]) => r).sort((a, b) => a.seq - b.seq)
    return { itens: todos.slice(0, limite), temMais: todos.length > limite }
  }
}
