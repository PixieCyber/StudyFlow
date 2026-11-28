import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb'
import { PutCommand, QueryCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { unmarshall } from '@aws-sdk/util-dynamodb'
import type { Armazem, PedidoGravacao, RegistroArmazenado, ResultadoGravacao } from './armazem'

/**
 * Tabela única (provisionada, sem autoscaling):
 *   PK = U#<sub do Cognito>     SK = R#<entidade>#<id>
 *   LSI `porSeq`: PK + `seq` (número) → leitura das mudanças em ordem de gravação.
 * Um item por registro, sempre dentro da partição da usuária: não há como ler ou gravar na de outra pessoa.
 */
export class ArmazemDynamo implements Armazem {
  constructor(private readonly doc: Pick<DynamoDBDocumentClient, 'send'>, private readonly tabela: string) {}

  private paraItem(userId: string, p: PedidoGravacao) {
    const version = p.baseVersion + 1
    return {
      PK: `U#${userId}`,
      SK: `R#${p.entity}#${p.id}`,
      entity: p.entity,
      id: p.id,
      version,
      seq: p.seq,
      lastOpId: p.opId,
      registro: { ...p.registro, version },
    }
  }

  private lerItem(bruto: Record<string, unknown> | undefined): RegistroArmazenado | undefined {
    if (!bruto) return undefined
    const i = bruto as Record<string, any>
    return { entity: i.entity, id: i.id, version: i.version, seq: i.seq, lastOpId: i.lastOpId, registro: i.registro }
  }

  async gravar(userId: string, p: PedidoGravacao): Promise<ResultadoGravacao> {
    const item = this.paraItem(userId, p)
    const condicao = p.baseVersion === 0
      ? { ConditionExpression: 'attribute_not_exists(PK)' }
      : { ConditionExpression: '#v = :base', ExpressionAttributeNames: { '#v': 'version' }, ExpressionAttributeValues: { ':base': p.baseVersion } }
    try {
      await this.doc.send(new PutCommand({ TableName: this.tabela, Item: item, ReturnValuesOnConditionCheckFailure: 'ALL_OLD', ...condicao }))
      return { status: 'aplicado', atual: this.lerItem(item)! }
    } catch (e) {
      if (!(e instanceof ConditionalCheckFailedException)) throw e
      const atual = this.lerItem(e.Item ? unmarshall(e.Item) : undefined)
      if (!atual) {
        // Esperava a versão X mas o servidor não tem o registro: recria (não há o que conflitar).
        await this.doc.send(new PutCommand({ TableName: this.tabela, Item: item, ConditionExpression: 'attribute_not_exists(PK)' }))
        return { status: 'aplicado', atual: this.lerItem(item)! }
      }
      // Reenvio de uma operação que já tinha sido aplicada (a resposta se perdeu no caminho).
      if (atual.lastOpId === p.opId) return { status: 'duplicado', atual }
      return { status: 'conflito', atual }
    }
  }

  async listarDesde(userId: string, cursor: number, limite: number) {
    const r = await this.doc.send(new QueryCommand({
      TableName: this.tabela,
      IndexName: 'porSeq',
      KeyConditionExpression: 'PK = :pk AND seq > :c',
      ExpressionAttributeValues: { ':pk': `U#${userId}`, ':c': cursor },
      Limit: limite,
    }))
    return { itens: (r.Items ?? []).map((i) => this.lerItem(i)!), temMais: Boolean(r.LastEvaluatedKey) }
  }
}
