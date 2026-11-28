/** Configuração pública do backend. Tudo vem de variáveis VITE_* (visíveis no navegador): nunca há segredo aqui. */
export interface ConfigAws {
  apiBaseUrl: string
  userPoolId: string
  clientId: string
  region: string
}

type Env = Record<string, string | undefined>

/** Devolve a configuração ou `null` se o backend ainda não foi configurado (o app segue offline). */
export function lerConfigAws(env: Env = import.meta.env as Env): ConfigAws | null {
  const apiBaseUrl = (env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
  const userPoolId = (env.VITE_COGNITO_USER_POOL_ID ?? '').trim()
  const clientId = (env.VITE_COGNITO_CLIENT_ID ?? '').trim()
  const region = (env.VITE_AWS_REGION ?? '').trim()
  if (!apiBaseUrl || !userPoolId || !clientId || !region) return null
  if (!/^https:\/\//.test(apiBaseUrl) && !/^http:\/\/localhost(:\d+)?$/.test(apiBaseUrl)) return null
  return { apiBaseUrl, userPoolId, clientId, region }
}
