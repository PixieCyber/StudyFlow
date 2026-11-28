import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb'
import { marshall } from '@aws-sdk/util-dynamodb'
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it, vi } from 'vitest'
import type { OperacaoSync, RequisicaoSync } from '@studyflow/shared'
import { ArmazemMemoria } from '../src/armazem'
import { ArmazemDynamo } from '../src/dynamo'
import { criarHandler } from '../src/handler'
import { processarSync } from '../src/sincronizacao'

const ID = '11111111-1111-4111-8111-111111111111'
const ID2 = '22222222-2222-4222-8222-222222222222'
const DEV = '33333333-3333-4333-8333-333333333333'
const op = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const T = '2026-11-28T10:00:00.000Z'

function concurso(id = ID, extra: Record<string, unknown> = {}) {
  return { id, nome: 'BB', instituicao: 'Banco do Brasil', createdAt: T, updatedAt: T, deletedAt: null, deviceId: DEV, version: 0, ...extra }
}
function upsert(n: number, base: number, payload: Record<string, unknown> = concurso(), recordId = ID): OperacaoSync {
  return { opId: op(n), entity: 'concurso', recordId, op: 'upsert', baseVersion: base, payload }
}
const req = (operacoes: OperacaoSync[], cursor?: number): RequisicaoSync => ({ deviceId: DEV, operacoes, cursor })

describe('processarSync', () => {
  it('cria (base 0), edita com a base certa e recusa base antiga como conflito', async () => {
    const a = new ArmazemMemoria()
    const r1 = await processarSync('u1', req([upsert(1, 0)]), a, 1000)
    expect(r1.resultados[0]).toMatchObject({ status: 'aplicado', version: 1 })
    const r2 = await processarSync('u1', req([upsert(2, 1, concurso(ID, { nome: 'BB 2' }))]), a, 2000)
    expect(r2.resultados[0]).toMatchObject({ status: 'aplicado', version: 2 })
    const r3 = await processarSync('u1', req([upsert(3, 1, concurso(ID, { nome: 'Outro aparelho' }))]), a, 3000)
    expect(r3.resultados[0].status).toBe('conflito')
    expect(r3.resultados[0].servidor).toMatchObject({ version: 2, registro: { nome: 'BB 2' } })
    // o servidor ficou como estava: nada foi sobrescrito
    expect([...a.dados.values()][0].registro.nome).toBe('BB 2')
  })

  it('criar com base 0 um registro que já existe é conflito', async () => {
    const a = new ArmazemMemoria()
    await processarSync('u1', req([upsert(1, 0)]), a, 1000)
    const r = await processarSync('u1', req([upsert(2, 0)]), a, 2000)
    expect(r.resultados[0].status).toBe('conflito')
  })

  it('reenviar a mesma operação é seguro (duplicado) e não muda a versão', async () => {
    const a = new ArmazemMemoria()
    await processarSync('u1', req([upsert(1, 0)]), a, 1000)
    const r = await processarSync('u1', req([upsert(1, 0)]), a, 2000)
    expect(r.resultados[0]).toMatchObject({ status: 'duplicado', version: 1 })
  })

  it('exclusão grava tombstone e continua sincronizando', async () => {
    const a = new ArmazemMemoria()
    await processarSync('u1', req([upsert(1, 0)]), a, 1000)
    const r = await processarSync('u1', req([{ ...upsert(2, 1, concurso(ID, { deletedAt: T })), op: 'delete' }], 0), a, 2000)
    expect(r.resultados[0]).toMatchObject({ status: 'aplicado', version: 2 })
    expect(r.mudancas![0].registro.deletedAt).toBe(T)
  })

  it('recusa operações inválidas sem derrubar as outras do lote', async () => {
    const a = new ArmazemMemoria()
    const r = await processarSync('u1', req([
      upsert(1, 0, concurso(ID2), ID),                                  // id do payload ≠ recordId
      { ...upsert(2, 0), op: 'delete' },                                // delete sem deletedAt
      upsert(3, 0, concurso(ID, { deletedAt: T })),                     // upsert com deletedAt
      upsert(4, 0, { ...concurso(), nome: '' }),                        // dados inválidos
      upsert(5, 0, { ...concurso(), createdAt: 'ontem' }),              // envelope inválido
      upsert(6, 0, concurso(ID, { observacoes: 'x'.repeat(200_000) })), // grande demais
      upsert(7, 0),                                                     // válida
    ]), a, 1000)
    expect(r.resultados.map((x) => x.status)).toEqual(['invalido', 'invalido', 'invalido', 'invalido', 'invalido', 'invalido', 'aplicado'])
    expect(r.resultados.every((x) => x.status === 'aplicado' || !x.motivo?.includes('Error'))).toBe(true)
  })

  it('campos desconhecidos e `version` enviada pelo aparelho são ignorados (a versão é do servidor)', async () => {
    const a = new ArmazemMemoria()
    await processarSync('u1', req([upsert(1, 0, concurso(ID, { version: 99, admin: true }))]), a, 1000)
    const guardado = [...a.dados.values()][0]
    expect(guardado.version).toBe(1)
    expect(guardado.registro).not.toHaveProperty('admin')
    expect(guardado.registro.version).toBe(1)
  })

  it('cada usuária só enxerga e altera a própria partição', async () => {
    const a = new ArmazemMemoria()
    await processarSync('u1', req([upsert(1, 0)]), a, 1000)
    const doOutro = await processarSync('u2', req([], 0), a, 2000)
    expect(doOutro.mudancas).toEqual([])
    // u2 grava o mesmo id sem conflito: são registros diferentes
    const r = await processarSync('u2', req([upsert(2, 0)]), a, 3000)
    expect(r.resultados[0].status).toBe('aplicado')
    expect(a.dados.size).toBe(2)
  })

  it('devolve mudanças a partir do cursor, em ordem, com paginação', async () => {
    const a = new ArmazemMemoria()
    const ids = Array.from({ length: 3 }, (_, i) => `4444444${i}-4444-4444-8444-444444444444`)
    await processarSync('u1', req(ids.map((id, i) => upsert(i + 1, 0, concurso(id), id))), a, 5)
    const todos = await processarSync('u1', req([], 0), a, 9)
    expect(todos.mudancas!.map((m) => m.id)).toEqual(ids)
    expect(todos.temMais).toBe(false)
    const depois = await processarSync('u1', req([], todos.mudancas![1].seq), a, 9)
    expect(depois.mudancas!.map((m) => m.id)).toEqual([ids[2]])
    expect(depois.cursor).toBe(todos.mudancas![2].seq)
    const vazio = await processarSync('u1', req([], depois.cursor), a, 9)
    expect(vazio.mudancas).toEqual([])
    expect(vazio.cursor).toBe(depois.cursor)
  })

  it('sem cursor não devolve mudanças', async () => {
    const r = await processarSync('u1', req([upsert(1, 0)]), new ArmazemMemoria(), 1)
    expect(r.mudancas).toBeUndefined()
  })
})

// ------------------------------------------------------------------ handler

const evento = (corpo: unknown, extra: Partial<APIGatewayProxyEventV2> = {}): APIGatewayProxyEventV2 => ({
  version: '2.0', routeKey: '$default', rawPath: '/sync', rawQueryString: '', isBase64Encoded: false,
  headers: { authorization: 'Bearer token-bom', origin: 'https://studyflow.vercel.app' },
  requestContext: { http: { method: 'POST' } } as APIGatewayProxyEventV2['requestContext'],
  body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  ...extra,
})

function montar(sobre: Partial<Parameters<typeof criarHandler>[0]> = {}) {
  const log = vi.fn()
  const armazem = new ArmazemMemoria()
  const h = criarHandler({
    armazem,
    validarToken: async (t) => { if (t !== 'token-bom') throw new Error('jwt expirado'); return { sub: 'u1' } },
    origensPermitidas: ['https://studyflow.vercel.app', 'http://localhost:5173'],
    log,
    agora: () => 1000,
    ...sobre,
  })
  return { h, log, armazem }
}
const corpoOk = req([upsert(1, 0)], 0)

describe('handler', () => {
  it('200 com token válido e grava na partição do token', async () => {
    const { h, armazem } = montar()
    const r = (await h(evento(corpoOk))) as { statusCode: number; body: string }
    expect(r.statusCode).toBe(200)
    expect(JSON.parse(r.body).resultados[0].status).toBe('aplicado')
    expect([...armazem.dados.keys()][0].startsWith('u1|')).toBe(true)
  })
  it('aceita corpo em base64', async () => {
    const { h } = montar()
    const r = (await h(evento(Buffer.from(JSON.stringify(corpoOk)).toString('base64'), { isBase64Encoded: true }))) as { statusCode: number }
    expect(r.statusCode).toBe(200)
  })
  it('401 sem token, com token inválido ou com formato errado', async () => {
    const { h } = montar()
    for (const authorization of [undefined, 'Bearer ruim', 'Basic abc']) {
      const r = (await h(evento(corpoOk, { headers: { authorization, origin: 'https://studyflow.vercel.app' } }))) as { statusCode: number; body: string }
      expect(r.statusCode).toBe(401)
      expect(r.body).not.toContain('jwt')
    }
  })
  it('403 para origem não autorizada e para outra conta', async () => {
    expect(((await montar().h(evento(corpoOk, { headers: { authorization: 'Bearer token-bom', origin: 'https://malicioso.example' } }))) as { statusCode: number }).statusCode).toBe(403)
    expect(((await montar({ subPermitido: 'outra' }).h(evento(corpoOk))) as { statusCode: number }).statusCode).toBe(403)
    expect(((await montar({ subPermitido: 'u1' }).h(evento(corpoOk))) as { statusCode: number }).statusCode).toBe(200)
  })
  it('400 para JSON quebrado ou fora do formato; 413 para corpo enorme; 404 para outra rota', async () => {
    const { h } = montar()
    expect(((await h(evento('{nao e json'))) as { statusCode: number }).statusCode).toBe(400)
    expect(((await h(evento({ deviceId: 'x', operacoes: [] }))) as { statusCode: number }).statusCode).toBe(400)
    const demais = req(Array.from({ length: 11 }, (_, i) => upsert(i + 1, 0)))
    expect(((await h(evento(demais))) as { statusCode: number }).statusCode).toBe(400)
    expect(((await h(evento('x'.repeat(1_000_001)))) as { statusCode: number }).statusCode).toBe(413)
    expect(((await h(evento(corpoOk, { rawPath: '/outra' }))) as { statusCode: number }).statusCode).toBe(404)
    expect(((await h(evento(corpoOk, { requestContext: { http: { method: 'GET' } } as APIGatewayProxyEventV2['requestContext'] }))) as { statusCode: number }).statusCode).toBe(404)
  })
  it('503 quando o DynamoDB limita a capacidade; 500 genérico sem vazar detalhes', async () => {
    const limite = Object.assign(new Error('Throughput exceeds'), { name: 'ProvisionedThroughputExceededException' })
    const r1 = (await montar({ armazem: { gravar: async () => { throw limite }, listarDesde: async () => ({ itens: [], temMais: false }) } }).h(evento(corpoOk))) as { statusCode: number; headers: Record<string, string> }
    expect(r1.statusCode).toBe(503)
    expect(r1.headers['retry-after']).toBe('5')
    const m = montar({ armazem: { gravar: async () => { throw new Error('senha do banco: segredo123') }, listarDesde: async () => ({ itens: [], temMais: false }) } })
    const r2 = (await m.h(evento(corpoOk))) as { statusCode: number; body: string }
    expect(r2.statusCode).toBe(500)
    expect(r2.body).not.toContain('segredo123')
    expect(m.log).toHaveBeenCalled()
  })
})

// ------------------------------------------------------------------ DynamoDB (cliente simulado)

/** Simula só o que o ArmazemDynamo usa: Put condicional (2 formas) e Query na LSI. */
function dynamoFalso() {
  const itens = new Map<string, Record<string, any>>()
  const chamadas: unknown[] = []
  const send = async (cmd: unknown) => {
    chamadas.push(cmd)
    if (cmd instanceof PutCommand) {
      const i = cmd.input.Item as Record<string, any>
      const chave = `${i.PK}|${i.SK}`
      const atual = itens.get(chave)
      const c = cmd.input.ConditionExpression
      const ok = c === 'attribute_not_exists(PK)' ? !atual : c === '#v = :base' ? atual?.version === cmd.input.ExpressionAttributeValues![':base'] : true
      if (!ok) throw new ConditionalCheckFailedException({ message: 'x', $metadata: {}, Item: atual ? marshall(atual) : undefined })
      itens.set(chave, i)
      return {}
    }
    if (cmd instanceof QueryCommand) {
      const v = cmd.input.ExpressionAttributeValues!
      const todos = [...itens.values()].filter((i) => i.PK === v[':pk'] && i.seq > v[':c']).sort((a, b) => a.seq - b.seq)
      const lim = cmd.input.Limit!
      return { Items: todos.slice(0, lim), LastEvaluatedKey: todos.length > lim ? { PK: 'x' } : undefined }
    }
    throw new Error('comando inesperado')
  }
  return { itens, chamadas, send }
}

describe('ArmazemDynamo', () => {
  const novo = () => { const f = dynamoFalso(); return { f, a: new ArmazemDynamo(f as never, 'tabela') } }

  it('usa a partição da usuária, o índice porSeq e as condições certas', async () => {
    const { f, a } = novo()
    await processarSync('abc', req([upsert(1, 0)], 0), a, 1000)
    expect([...f.itens.values()][0]).toMatchObject({ PK: 'U#abc', SK: `R#concurso#${ID}`, version: 1, lastOpId: op(1) })
    const put = f.chamadas[0] as PutCommand
    expect(put.input.ConditionExpression).toBe('attribute_not_exists(PK)')
    expect(put.input.ReturnValuesOnConditionCheckFailure).toBe('ALL_OLD')
    const q = f.chamadas[f.chamadas.length - 1] as QueryCommand
    expect(q.input.IndexName).toBe('porSeq')
    expect(q.input.ExpressionAttributeValues![':pk']).toBe('U#abc')
  })
  it('mesmas regras do armazém em memória: edição, conflito, duplicado', async () => {
    const { a } = novo()
    expect((await processarSync('u', req([upsert(1, 0)]), a, 1)).resultados[0].status).toBe('aplicado')
    expect((await processarSync('u', req([upsert(2, 1)]), a, 2)).resultados[0]).toMatchObject({ status: 'aplicado', version: 2 })
    expect((await processarSync('u', req([upsert(3, 1)]), a, 3)).resultados[0].status).toBe('conflito')
    expect((await processarSync('u', req([upsert(2, 1)]), a, 4)).resultados[0]).toMatchObject({ status: 'duplicado', version: 2 })
    expect((await processarSync('u', req([upsert(4, 0)]), a, 5)).resultados[0].status).toBe('conflito')
  })
  it('se o servidor não tem o registro mas o aparelho esperava a versão 3, recria em vez de falhar', async () => {
    const { f, a } = novo()
    const r = await processarSync('u', req([upsert(1, 3)]), a, 1)
    expect(r.resultados[0]).toMatchObject({ status: 'aplicado', version: 4 })
    expect(f.itens.size).toBe(1)
  })
  it('outro erro do DynamoDB não é engolido', async () => {
    const a = new ArmazemDynamo({ send: async () => { throw new Error('rede') } } as never, 't')
    await expect(processarSync('u', req([upsert(1, 0)]), a, 1)).rejects.toThrow('rede')
  })
  it('paginação sinaliza temMais pelo LastEvaluatedKey', async () => {
    const { a } = novo()
    const ids = Array.from({ length: 3 }, (_, i) => `5555555${i}-5555-4555-8555-555555555555`)
    await processarSync('u', req(ids.map((id, i) => upsert(i + 1, 0, concurso(id), id))), a, 1)
    const p = await a.listarDesde('u', 0, 2)
    expect(p.itens).toHaveLength(2)
    expect(p.temMais).toBe(true)
  })
})
