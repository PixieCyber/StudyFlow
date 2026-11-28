import { LIMITE_OPERACOES, requisicaoSyncSchema } from '@studyflow/shared'
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda'
import type { Armazem } from './armazem'
import { processarSync } from './sincronizacao'

export interface Dependencias {
  armazem: Armazem
  /** Valida o token de acesso do Cognito e devolve o `sub`; lança erro se for inválido/expirado. */
  validarToken: (token: string) => Promise<{ sub: string }>
  origensPermitidas: string[]
  /** Se preenchido, só este `sub` pode usar a API (a conta pessoal). */
  subPermitido?: string
  agora?: () => number
  log?: (...args: unknown[]) => void
}

const LIMITE_CORPO_BYTES = 1_000_000

const resposta = (status: number, corpo: unknown, extra: Record<string, string> = {}): APIGatewayProxyResultV2 => ({
  statusCode: status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
  body: JSON.stringify(corpo),
})

const ehLimite = (e: unknown) => {
  const nome = (e as { name?: string })?.name ?? ''
  return nome === 'ProvisionedThroughputExceededException' || nome === 'ThrottlingException' || nome === 'RequestLimitExceeded'
}

/** Erros devolvidos ao app são sempre genéricos; o detalhe vai só para o log (CloudWatch). */
export function criarHandler(dep: Dependencias) {
  const agora = dep.agora ?? Date.now
  const log = dep.log ?? ((...a: unknown[]) => console.error(...a))

  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    try {
      const metodo = event.requestContext?.http?.method
      if (metodo !== 'POST' || event.rawPath !== '/sync') return resposta(404, { erro: 'nao_encontrado' })

      const origem = event.headers?.origin
      if (origem && !dep.origensPermitidas.includes(origem)) return resposta(403, { erro: 'origem_nao_permitida' })

      const auth = event.headers?.authorization ?? ''
      const token = /^Bearer (.+)$/i.exec(auth)?.[1]
      if (!token) return resposta(401, { erro: 'nao_autorizado' })
      let sub: string
      try {
        sub = (await dep.validarToken(token)).sub
      } catch {
        return resposta(401, { erro: 'nao_autorizado' })
      }
      if (dep.subPermitido && sub !== dep.subPermitido) return resposta(403, { erro: 'acesso_negado' })

      const bruto = event.isBase64Encoded && event.body ? Buffer.from(event.body, 'base64').toString('utf8') : (event.body ?? '')
      if (Buffer.byteLength(bruto) > LIMITE_CORPO_BYTES) return resposta(413, { erro: 'requisicao_grande_demais' })
      let json: unknown
      try {
        json = JSON.parse(bruto)
      } catch {
        return resposta(400, { erro: 'requisicao_invalida' })
      }
      const req = requisicaoSyncSchema.safeParse(json)
      if (!req.success) return resposta(400, { erro: 'requisicao_invalida', maximoOperacoes: LIMITE_OPERACOES })

      return resposta(200, await processarSync(sub, req.data, dep.armazem, agora()))
    } catch (e) {
      if (ehLimite(e)) return resposta(503, { erro: 'ocupado' }, { 'retry-after': '5' })
      log('erro interno em /sync', e)
      return resposta(500, { erro: 'erro_interno' })
    }
  }
}
