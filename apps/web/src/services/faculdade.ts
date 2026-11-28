import { diasAte } from './painel'

export interface AtividadeBase {
  tipo: 'aula' | 'trabalho' | 'prova'
  concluida: boolean
  prazo?: string
  nota?: number
  notaMaxima?: number
}

export const rotuloTipoAtividade = { aula: 'Aula', trabalho: 'Trabalho', prova: 'Prova' } as const

/**
 * Média na escala de 0 a 10: soma das notas ÷ soma das notas máximas × 10, só das atividades que já têm nota.
 * (Uma prova de 0 a 10 e um trabalho de 0 a 5 pesam proporcionalmente ao valor de cada um.)
 * Sem nenhuma nota lançada, devolve null: nada de média inventada.
 */
export function mediaDe(atividades: AtividadeBase[]): number | null {
  let soma = 0
  let maximo = 0
  for (const a of atividades) {
    if (a.nota === undefined) continue
    soma += a.nota
    maximo += a.notaMaxima ?? 10
  }
  return maximo > 0 ? (soma / maximo) * 10 : null
}

export const formatarNota = (n: number | null) => (n === null ? '—' : (Math.round(n * 100) / 100).toString().replace('.', ','))

export function progressoAtividades(atividades: AtividadeBase[]): { total: number; concluidas: number; percentual: number } {
  const concluidas = atividades.filter((a) => a.concluida).length
  return { total: atividades.length, concluidas, percentual: atividades.length ? (concluidas / atividades.length) * 100 : 0 }
}

export type SituacaoPrazo = 'atrasado' | 'hoje' | 'proximo' | 'futuro'

/** Dia (yyyy-MM-dd) de um prazo, no fuso do aparelho. */
const diaDoPrazo = (prazo: string) => {
  const d = new Date(prazo)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function situacaoPrazo(prazo: string, hoje: string): SituacaoPrazo {
  const dias = diasAte(diaDoPrazo(prazo), hoje)
  if (dias < 0) return 'atrasado'
  if (dias === 0) return 'hoje'
  return dias <= 7 ? 'proximo' : 'futuro'
}

/** Atividades pendentes com prazo, da mais urgente (atrasadas primeiro) para a mais distante. */
export function pendentesComPrazo<T extends AtividadeBase>(atividades: T[]): T[] {
  return atividades
    .filter((a) => !a.concluida && a.prazo)
    .sort((a, b) => a.prazo!.localeCompare(b.prazo!))
}
