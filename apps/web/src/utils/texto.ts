/** Minúsculas e sem acentos, para busca e filtro offline. */
export function normalizarTexto(valor: string): string {
  return valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}
