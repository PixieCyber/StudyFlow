import type { RequisicaoSync, RespostaSync } from '@studyflow/shared'
import type { ConfigAws } from '@/aws/config'
import { tokenValido } from '@/auth/sessao'

export type TipoErroApi = 'offline' | 'nao_autorizado' | 'ocupado' | 'servidor'
export class ErroApi extends Error {
  constructor(public tipo: TipoErroApi, mensagem: string) {
    super(mensagem)
  }
}

export type ChamarApi = (req: RequisicaoSync) => Promise<RespostaSync>

/** Cliente da Lambda: só conversa com a URL configurada e sempre com o token do Cognito. */
export function criarApi(cfg: ConfigAws, f: typeof fetch = fetch, obterToken: () => Promise<string | null> = () => tokenValido(cfg, f)): ChamarApi {
  return async (req) => {
    let token: string | null
    try {
      token = await obterToken()
    } catch {
      throw new ErroApi('offline', 'Sem conexão com a internet.')
    }
    if (!token) throw new ErroApi('nao_autorizado', 'Entre na sua conta para sincronizar.')
    let r: Response
    try {
      r = await f(`${cfg.apiBaseUrl}/sync`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(req) })
    } catch {
      throw new ErroApi('offline', 'Sem conexão com a internet.')
    }
    if (r.status === 401 || r.status === 403) throw new ErroApi('nao_autorizado', 'Acesso negado pelo servidor. Entre de novo.')
    if (r.status === 503 || r.status === 429) throw new ErroApi('ocupado', 'Servidor ocupado. Tentaremos de novo em instantes.')
    if (!r.ok) throw new ErroApi('servidor', 'O servidor não conseguiu processar a sincronização.')
    return (await r.json()) as RespostaSync
  }
}
