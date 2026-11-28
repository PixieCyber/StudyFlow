import { addDays, format, parseISO, startOfMonth } from 'date-fns'
import { diaLocal, inicioDaSemana } from './painel'

/** Períodos dos relatórios. `inicio` nulo = desde o primeiro registro. */
export type PeriodoRelatorio = '7d' | '30d' | '90d' | 'mes' | 'tudo'

export const rotuloPeriodo: Record<PeriodoRelatorio, string> = { '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', '90d': 'Últimos 90 dias', mes: 'Este mês', tudo: 'Tudo' }

/** Intervalo [inicio, fim] em yyyy-MM-dd. Os "últimos N dias" incluem hoje. */
export function intervaloDoPeriodo(p: PeriodoRelatorio, hoje: string): { inicio?: string; fim: string } {
  const h = parseISO(hoje)
  const dias = { '7d': 6, '30d': 29, '90d': 89 } as const
  if (p === 'tudo') return { fim: hoje }
  if (p === 'mes') return { inicio: format(startOfMonth(h), 'yyyy-MM-dd'), fim: hoje }
  return { inicio: format(addDays(h, -dias[p]), 'yyyy-MM-dd'), fim: hoje }
}

export const dentro = (dia: string, inicio: string | undefined, fim: string) => (!inicio || dia >= inicio) && dia <= fim

export interface SessaoBase { inicio: string; duracaoSegundos: number; categoria: string; concursoId?: string | null }

/** Segundos por dia local, só dias com sessão, em ordem. */
export function segundosPorDia(sessoes: SessaoBase[]): Array<{ dia: string; segundos: number }> {
  const m = new Map<string, number>()
  for (const s of sessoes) m.set(diaLocal(s.inicio), (m.get(diaLocal(s.inicio)) ?? 0) + s.duracaoSegundos)
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([dia, segundos]) => ({ dia, segundos }))
}

/** Segundos por semana (segunda a domingo). */
export function segundosPorSemana(sessoes: SessaoBase[]): Array<{ semana: string; segundos: number }> {
  const m = new Map<string, number>()
  for (const s of sessoes) {
    const w = inicioDaSemana(diaLocal(s.inicio))
    m.set(w, (m.get(w) ?? 0) + s.duracaoSegundos)
  }
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([semana, segundos]) => ({ semana, segundos }))
}

export const rotuloCategoriaSessao: Record<string, string> = { concurso: 'Concursos', faculdade: 'Faculdade', curso: 'Cursos', idioma: 'Idiomas', outro: 'Outros' }

export function segundosPorCategoria(sessoes: SessaoBase[]): Array<{ categoria: string; segundos: number }> {
  const m = new Map<string, number>()
  for (const s of sessoes) m.set(s.categoria, (m.get(s.categoria) ?? 0) + s.duracaoSegundos)
  return [...m].sort(([, a], [, b]) => b - a).map(([categoria, segundos]) => ({ categoria, segundos }))
}

/** Dias distintos com sessão e média de segundos por dia estudado (null sem sessões). */
export function mediaPorDiaEstudado(sessoes: SessaoBase[]): { dias: number; mediaSegundos: number | null } {
  const d = segundosPorDia(sessoes)
  return { dias: d.length, mediaSegundos: d.length ? d.reduce((a, x) => a + x.segundos, 0) / d.length : null }
}

export const NOTAS = ['errei', 'dificil', 'bom', 'facil'] as const
/** Contagem de revisões de flashcards por nota e taxa de lembrança (bom + fácil / total; null sem revisões). */
export function resumoRevisoes(notas: string[]): { total: number; porNota: Record<(typeof NOTAS)[number], number>; taxaLembranca: number | null } {
  const porNota = { errei: 0, dificil: 0, bom: 0, facil: 0 }
  for (const n of notas) if (n in porNota) porNota[n as keyof typeof porNota] += 1
  const total = NOTAS.reduce((a, n) => a + porNota[n], 0)
  return { total, porNota, taxaLembranca: total ? ((porNota.bom + porNota.facil) / total) * 100 : null }
}

/** Uma linha por dia com algum registro: minutos estudados, questões, acertos e revisões de flashcards. */
export function resumoDiario(
  sessoes: Array<{ inicio: string; duracaoSegundos: number }>,
  questoes: Array<{ data: string; total: number; acertos: number }>,
  revisoes: Array<{ data: string }>,
): Array<{ dia: string; minutos: number; questoes: number; acertos: number; revisoes: number }> {
  const m = new Map<string, { dia: string; minutos: number; questoes: number; acertos: number; revisoes: number }>()
  const linha = (dia: string) => m.get(dia) ?? (m.set(dia, { dia, minutos: 0, questoes: 0, acertos: 0, revisoes: 0 }), m.get(dia)!)
  for (const s of sessoes) linha(diaLocal(s.inicio)).minutos += Math.round(s.duracaoSegundos / 60)
  for (const q of questoes) { const l = linha(q.data); l.questoes += q.total; l.acertos += q.acertos }
  for (const r of revisoes) linha(diaLocal(r.data)).revisoes += 1
  return [...m.values()].sort((a, b) => a.dia.localeCompare(b.dia))
}
