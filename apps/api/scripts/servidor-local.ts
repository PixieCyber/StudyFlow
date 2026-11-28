/**
 * SERVIDOR LOCAL SÓ PARA DESENVOLVIMENTO E TESTES (nunca vai para a AWS).
 * Usa o mesmo handler da Lambda, mas com dados em memória e um "token" de mentira (qualquer valor que comece com "tok-").
 * Serve para testar a sincronização no navegador sem criar nenhum recurso na AWS.
 *
 *   npm run servidor-local -w @studyflow/api      (porta 8787)
 */
import { createServer } from 'node:http'
import { ArmazemMemoria } from '../src/armazem'
import { criarHandler } from '../src/handler'

const porta = Number(process.env.PORTA ?? 8787)
const origens = (process.env.ORIGENS ?? 'http://localhost:4174,http://localhost:5173').split(',')
const handler = criarHandler({
  armazem: new ArmazemMemoria(),
  validarToken: async (t) => { if (!t.startsWith('tok-')) throw new Error('token invalido'); return { sub: 'usuaria-local' } },
  origensPermitidas: origens,
})

createServer((req, res) => {
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST' }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return }
  const partes: Buffer[] = []
  req.on('data', (c) => partes.push(c))
  req.on('end', async () => {
    const r = (await handler({
      version: '2.0', routeKey: '$default', rawPath: new URL(req.url ?? '/', 'http://x').pathname, rawQueryString: '', isBase64Encoded: false,
      headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])),
      requestContext: { http: { method: req.method ?? 'GET' } } as never,
      body: Buffer.concat(partes).toString('utf8'),
    })) as { statusCode: number; headers: Record<string, string>; body: string }
    res.writeHead(r.statusCode, { ...r.headers, ...cors }).end(r.body)
  })
}).listen(porta, () => console.log(`servidor local de sincronização em http://localhost:${porta} (dados em memória)`))
