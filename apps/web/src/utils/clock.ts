/** Data e hora atuais em ISO 8601 (UTC). Centralizado para facilitar testes. */
export function agoraISO(): string {
  return new Date().toISOString()
}
