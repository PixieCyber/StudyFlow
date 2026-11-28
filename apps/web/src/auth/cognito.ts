import type { ConfigAws } from '@/aws/config'

/**
 * Login no Cognito direto pela API pública (sem biblioteca extra).
 * Fluxo USER_PASSWORD_AUTH: a senha só trafega por HTTPS até o Cognito e NUNCA é guardada pelo app;
 * só os tokens ficam no aparelho (veja sessao.ts).
 */

export interface TokensCognito {
  accessToken: string
  /** instante (ms) em que o access token expira */
  expiraEm: number
  refreshToken?: string
}

export type ResultadoLogin =
  | { tipo: 'ok'; tokens: TokensCognito & { refreshToken: string } }
  | { tipo: 'nova_senha'; desafio: string }

export type CodigoErroAuth = 'credenciais' | 'senha_fraca' | 'sessao_expirada' | 'limite' | 'offline' | 'desconhecido'
export class ErroAuth extends Error {
  constructor(public codigo: CodigoErroAuth, mensagem: string) {
    super(mensagem)
  }
}

const mensagens: Record<CodigoErroAuth, string> = {
  credenciais: 'E-mail ou senha incorretos.',
  senha_fraca: 'A nova senha não atende às regras (mínimo de 12 caracteres, com maiúscula, minúscula e número).',
  sessao_expirada: 'Sua sessão expirou. Entre de novo.',
  limite: 'Muitas tentativas. Espere um pouco e tente de novo.',
  offline: 'Sem conexão com a internet.',
  desconhecido: 'Não foi possível entrar agora. Tente de novo.',
}

type Fetch = typeof fetch

async function chamar(alvo: string, corpo: unknown, cfg: ConfigAws, f: Fetch): Promise<Record<string, any>> {
  let r: Response
  try {
    r = await f(`https://cognito-idp.${cfg.region}.amazonaws.com/`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${alvo}` },
      body: JSON.stringify(corpo),
    })
  } catch {
    throw new ErroAuth('offline', mensagens.offline)
  }
  const json = (await r.json().catch(() => ({}))) as Record<string, any>
  if (r.ok) return json
  const tipo = String(json.__type ?? '').split('#').pop()
  const codigo: CodigoErroAuth =
    tipo === 'NotAuthorizedException' || tipo === 'UserNotFoundException' ? 'credenciais'
    : tipo === 'InvalidPasswordException' ? 'senha_fraca'
    : tipo === 'TooManyRequestsException' || tipo === 'LimitExceededException' ? 'limite'
    : 'desconhecido'
  throw new ErroAuth(codigo, mensagens[codigo])
}

const paraTokens = (r: Record<string, any>, agora: number) => {
  const a = r.AuthenticationResult
  return { accessToken: a.AccessToken as string, expiraEm: agora + Number(a.ExpiresIn ?? 3600) * 1000, refreshToken: a.RefreshToken as string | undefined }
}

export async function entrar(email: string, senha: string, cfg: ConfigAws, f: Fetch = fetch, agora = Date.now()): Promise<ResultadoLogin> {
  const r = await chamar('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', ClientId: cfg.clientId, AuthParameters: { USERNAME: email, PASSWORD: senha } }, cfg, f)
  if (r.ChallengeName === 'NEW_PASSWORD_REQUIRED') return { tipo: 'nova_senha', desafio: r.Session }
  if (!r.AuthenticationResult?.RefreshToken) throw new ErroAuth('desconhecido', mensagens.desconhecido)
  return { tipo: 'ok', tokens: paraTokens(r, agora) as TokensCognito & { refreshToken: string } }
}

/** Primeiro acesso: o Cognito pede para trocar a senha temporária. */
export async function definirNovaSenha(email: string, novaSenha: string, desafio: string, cfg: ConfigAws, f: Fetch = fetch, agora = Date.now()): Promise<ResultadoLogin> {
  const r = await chamar('RespondToAuthChallenge', { ChallengeName: 'NEW_PASSWORD_REQUIRED', ClientId: cfg.clientId, Session: desafio, ChallengeResponses: { USERNAME: email, NEW_PASSWORD: novaSenha } }, cfg, f)
  if (!r.AuthenticationResult?.RefreshToken) throw new ErroAuth('sessao_expirada', mensagens.sessao_expirada)
  return { tipo: 'ok', tokens: paraTokens(r, agora) as TokensCognito & { refreshToken: string } }
}

export async function renovar(refreshToken: string, cfg: ConfigAws, f: Fetch = fetch, agora = Date.now()): Promise<TokensCognito> {
  try {
    const r = await chamar('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', ClientId: cfg.clientId, AuthParameters: { REFRESH_TOKEN: refreshToken } }, cfg, f)
    return paraTokens(r, agora)
  } catch (e) {
    // Refresh token vencido ou revogado = sessão acabou de verdade. Falha de rede NÃO derruba a sessão.
    if (e instanceof ErroAuth && e.codigo === 'credenciais') throw new ErroAuth('sessao_expirada', mensagens.sessao_expirada)
    throw e
  }
}

/** Invalida o refresh token no Cognito (melhor esforço: se estiver offline, a sessão local é apagada do mesmo jeito). */
export async function revogar(refreshToken: string, cfg: ConfigAws, f: Fetch = fetch): Promise<void> {
  try {
    await chamar('RevokeToken', { Token: refreshToken, ClientId: cfg.clientId }, cfg, f)
  } catch {
    /* sem rede: o token expira sozinho em até 30 dias */
  }
}
