import type { ConfigAws } from '@/aws/config'
import { ErroAuth, renovar, type TokensCognito } from './cognito'
import { lerPreferencia, salvarPreferencia } from '@/utils/storage'

/**
 * Sessão guardada no aparelho: e-mail + tokens (nunca a senha).
 * Fica em localStorage: um script malicioso na página conseguiria ler, por isso o app não carrega scripts de terceiros.
 */
export interface Sessao {
  email: string
  accessToken: string
  expiraEm: number
  refreshToken: string
}

const CHAVE = 'studyflow:sessao'

export function lerSessao(): Sessao | null {
  try {
    const s = JSON.parse(lerPreferencia(CHAVE) ?? 'null') as Sessao | null
    return s && typeof s.accessToken === 'string' && typeof s.refreshToken === 'string' && typeof s.email === 'string' ? s : null
  } catch {
    return null
  }
}

export const salvarSessao = (s: Sessao) => salvarPreferencia(CHAVE, JSON.stringify(s))

export function limparSessao(): void {
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* sem storage: nada a limpar */
  }
}

/**
 * Access token válido (renova se faltar menos de 1 minuto). Devolve `null` se não há sessão ou se ela expirou
 * (nesse caso a sessão local é apagada e a usuária precisa entrar de novo). Falha de rede lança `ErroAuth('offline')`.
 */
export async function tokenValido(cfg: ConfigAws, f: typeof fetch = fetch, agora = Date.now()): Promise<string | null> {
  const s = lerSessao()
  if (!s) return null
  if (s.expiraEm - 60_000 > agora) return s.accessToken
  try {
    const t: TokensCognito = await renovar(s.refreshToken, cfg, f, agora)
    salvarSessao({ ...s, accessToken: t.accessToken, expiraEm: t.expiraEm, refreshToken: t.refreshToken ?? s.refreshToken })
    return t.accessToken
  } catch (e) {
    if (e instanceof ErroAuth && e.codigo === 'sessao_expirada') {
      limparSessao()
      return null
    }
    throw e
  }
}
