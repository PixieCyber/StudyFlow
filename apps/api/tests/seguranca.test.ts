import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it, vi } from 'vitest'
import { ArmazemMemoria } from '../src/armazem'
import { criarHandler } from '../src/handler'
import { processarSync } from '../src/sincronizacao'

const ID = '11111111-1111-4111-8111-111111111111'
const DEV = '33333333-3333-4333-8333-333333333333'
const T = '2026-11-28T10:00:00.000Z'
const opId = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const concurso = (id = ID, extra: Record<string, unknown> = {}) => ({ id, nome: 'BB', instituicao: 'BB', createdAt: T, updatedAt: T, deletedAt: null, deviceId: DEV, version: 0, ...extra })

function evento(corpo: unknown, headers: Record<string, string> = {}): APIGatewayProxyEventV2 {
  return {
    version: '2.0', routeKey: '$default', rawPath: '/sync', rawQueryString: '', isBase64Encoded: false,
    headers: { authorization: 'Bearer token-bom', origin: 'https://studyflow.vercel.app', ...headers },
    requestContext: { http: { method: 'POST' } } as APIGatewayProxyEventV2['requestContext'],
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  }
}
function montar(armazem = new ArmazemMemoria()) {
  const log = vi.fn()
  const h = criarHandler({
    armazem,
    validarToken: async (t) => { if (t !== 'token-bom') throw new Error('jwt inválido: detalhe interno'); return { sub: 'u1' } },
    origensPermitidas: ['https://studyflow.vercel.app'],
    log,
    agora: () => 1000,
  })
  return { h, log, armazem }
}

function prng(semente: number) {
  let s = semente >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function lixo(rnd: () => number, fundo = 0): unknown {
  const x = rnd()
  if (fundo > 3 || x < 0.3) return [null, true, 0, -1, 1e308, 'x', '', '__proto__', '../../etc', 'R#x#y', 'U#u2', ID][Math.floor(rnd() * 12)]
  if (x < 0.6) return Array.from({ length: Math.floor(rnd() * 4) }, () => lixo(rnd, fundo + 1))
  const o: Record<string, unknown> = {}
  for (const k of ['opId', 'entity', 'recordId', 'op', 'baseVersion', 'payload', 'deviceId', 'operacoes', 'cursor', 'userId', '__proto__', 'constructor', 'id', 'version'])
    if (rnd() < 0.4) o[k] = lixo(rnd, fundo + 1)
  return o
}

describe('entradas hostis', () => {
  it('lixo aleatório nunca derruba a função (sem 500) nem vaza detalhes', async () => {
    const { h, log } = montar()
    const rnd = prng(99)
    const permitidos = new Set([200, 400])
    for (let i = 0; i < 300; i++) {
      const corpo = i % 5 === 0 ? '{"a":' + 'x'.repeat(i) : JSON.stringify(lixo(rnd))
      const r = (await h(evento(corpo))) as { statusCode: number; body: string }
      expect(permitidos.has(r.statusCode), `corpo ${corpo.slice(0, 80)} → ${r.statusCode}`).toBe(true)
      expect(r.body).not.toMatch(/stack|at .*\.ts|node_modules|Error:/)
    }
    expect(log).not.toHaveBeenCalled() // nenhum erro interno inesperado
  })

  it('operações com ids que tentam sair da partição ou mexer em chaves internas são recusadas', async () => {
    const a = new ArmazemMemoria()
    const maus = ['x#y', '../u2', 'U#u2#R#concurso#' + ID, ID + '#', '', ' ' + ID, ID.toUpperCase().replace(/-/g, '_')]
    const ops = maus.map((id, i) => ({ opId: opId(i + 1), entity: 'concurso' as const, recordId: id, op: 'upsert' as const, baseVersion: 0, payload: concurso(id) }))
    for (let i = 0; i < ops.length; i += 10) {
      const r = await processarSync('u1', { deviceId: DEV, operacoes: ops.slice(i, i + 10) }, a, 1000)
      expect(r.resultados.every((x) => x.status === 'invalido')).toBe(true)
    }
    expect(a.dados.size).toBe(0)
  })

  it('entidade desconhecida e payload com id diferente do recordId são recusados', async () => {
    const a = new ArmazemMemoria()
    const r = await processarSync('u1', {
      deviceId: DEV,
      operacoes: [
        { opId: opId(1), entity: 'usuarios' as never, recordId: ID, op: 'upsert', baseVersion: 0, payload: concurso() },
        { opId: opId(2), entity: 'concurso', recordId: ID, op: 'upsert', baseVersion: 0, payload: concurso('99999999-9999-4999-8999-999999999999') },
      ],
    } as never, a, 1000)
    expect(r.resultados.map((x) => x.status)).toEqual(['invalido', 'invalido'])
    expect(a.dados.size).toBe(0)
  })

  it('a usuária vem só do token: `userId` no corpo não muda a partição', async () => {
    const { h, armazem } = montar()
    const corpo = { deviceId: DEV, userId: 'u2', sub: 'u2', operacoes: [{ opId: opId(1), entity: 'concurso', recordId: ID, op: 'upsert', baseVersion: 0, payload: { ...concurso(), userId: 'u2' } }] }
    const r = (await h(evento(corpo))) as { statusCode: number }
    expect(r.statusCode).toBe(200)
    expect((await armazem.listarDesde('u1', 0, 100)).itens).toHaveLength(1)
    expect((await armazem.listarDesde('u2', 0, 100)).itens).toHaveLength(0)
  })

  it('mais de 10 operações por chamada é recusado inteiro', async () => {
    const { h, armazem } = montar()
    const ops = Array.from({ length: 11 }, (_, i) => ({ opId: opId(i + 1), entity: 'concurso', recordId: ID, op: 'upsert', baseVersion: 0, payload: concurso() }))
    const r = (await h(evento({ deviceId: DEV, operacoes: ops }))) as { statusCode: number }
    expect(r.statusCode).toBe(400)
    expect(armazem.dados.size).toBe(0)
  })

  it('registro maior que o limite é recusado sem derrubar os demais do lote', async () => {
    const a = new ArmazemMemoria()
    const grande = concurso(ID, { nome: 'x'.repeat(5000), observacoes: 'y'.repeat(150_000) })
    const r = await processarSync('u1', {
      deviceId: DEV,
      operacoes: [
        { opId: opId(1), entity: 'concurso', recordId: ID, op: 'upsert', baseVersion: 0, payload: grande },
        { opId: opId(2), entity: 'concurso', recordId: '22222222-2222-4222-8222-222222222222', op: 'upsert', baseVersion: 0, payload: concurso('22222222-2222-4222-8222-222222222222') },
      ],
    }, a, 1000)
    expect(r.resultados[0].status).toBe('invalido')
    expect(r.resultados[1].status).toBe('aplicado')
  })
})

describe('autenticação e origem', () => {
  it('erro do validador de token não vaza a mensagem interna', async () => {
    const { h } = montar()
    const r = (await h(evento({}, {}) as never)) as { statusCode: number }
    const ruim = (await h({ ...evento({ deviceId: DEV, operacoes: [] }), headers: { authorization: 'Bearer ruim', origin: 'https://studyflow.vercel.app' } })) as { statusCode: number; body: string }
    expect(r.statusCode).toBeGreaterThanOrEqual(400)
    expect(ruim.statusCode).toBe(401)
    expect(ruim.body).not.toMatch(/detalhe interno|jwt/i)
  })
  it('origem parecida com a autorizada é recusada', async () => {
    const { h } = montar()
    for (const origem of ['https://studyflow.vercel.app.evil.com', 'http://studyflow.vercel.app', 'https://evil.com', 'null', 'https://studyflow.vercel.app/']) {
      const r = (await h(evento({ deviceId: DEV, operacoes: [] }, { origin: origem }))) as { statusCode: number }
      expect(r.statusCode, origem).toBe(403)
    }
  })
  it('respostas nunca ficam em cache e sempre são JSON', async () => {
    const { h } = montar()
    const r = (await h(evento({ deviceId: DEV, operacoes: [] }))) as { headers: Record<string, string> }
    expect(r.headers['cache-control']).toBe('no-store')
    expect(r.headers['content-type']).toBe('application/json')
  })
  it('métodos e rotas diferentes de POST /sync dão 404 mesmo com token válido', async () => {
    const { h } = montar()
    for (const [metodo, rota] of [['GET', '/sync'], ['POST', '/'], ['POST', '/sync/x'], ['PUT', '/sync'], ['DELETE', '/sync']] as const) {
      const e = { ...evento({}), rawPath: rota, requestContext: { http: { method: metodo } } } as unknown as APIGatewayProxyEventV2
      expect(((await h(e)) as { statusCode: number }).statusCode, `${metodo} ${rota}`).toBe(404)
    }
  })
})
