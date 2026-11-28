// localStorage pode lançar erro (modo privado, cota cheia). Estes helpers nunca quebram o app.
export function lerPreferencia(chave: string): string | null {
  try {
    return localStorage.getItem(chave)
  } catch {
    return null
  }
}

export function salvarPreferencia(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor)
  } catch {
    /* sem persistência: a preferência vale só nesta sessão */
  }
}
