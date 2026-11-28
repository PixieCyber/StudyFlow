import { lerPreferencia, salvarPreferencia } from '@/utils/storage'

export type Tema = 'claro' | 'escuro' | 'sistema'
export const CHAVE_TEMA = 'studyflow:tema'

const escuro = (tema: Tema) =>
  tema === 'escuro' || (tema === 'sistema' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)

/** Liga ou desliga a classe `dark` no <html>. */
export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle('dark', escuro(tema))
}

export function lerTemaSalvo(): Tema {
  const v = lerPreferencia(CHAVE_TEMA)
  return v === 'escuro' || v === 'sistema' ? v : 'claro'
}

/** Guarda a escolha neste aparelho (para aplicar antes da primeira pintura) e aplica. */
export function definirTema(tema: Tema): void {
  salvarPreferencia(CHAVE_TEMA, tema)
  aplicarTema(tema)
}

/**
 * No início do app: aplica o tema do aparelho e depois confere o que está gravado nas configurações
 * (que podem ter vindo de outro aparelho).
 */
export async function sincronizarTema(): Promise<void> {
  aplicarTema(lerTemaSalvo())
  const { repositorios } = await import('@/repositories')
  const { lerConfiguracao } = await import('./configuracao')
  const cfg = await lerConfiguracao(repositorios.configuracao)
  if (cfg && cfg.tema !== lerTemaSalvo()) definirTema(cfg.tema)
}
