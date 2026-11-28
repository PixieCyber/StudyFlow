import { format, parseISO, startOfWeek } from 'date-fns'
import { normalizarTexto } from '@/utils/texto'

export interface RegistroBase {
  data: string
  total: number
  acertos: number
  tempoMinutos?: number
  disciplinaId: string | null
  topicoId: string | null
  banca?: string
}

export interface Resumo {
  questoes: number
  acertos: number
  erros: number
  /** 0 a 100; null quando não há questões */
  taxaAcerto: number | null
  taxaErro: number | null
  minutos: number
}

export function resumir(registros: RegistroBase[]): Resumo {
  const questoes = registros.reduce((s, r) => s + r.total, 0)
  const acertos = registros.reduce((s, r) => s + r.acertos, 0)
  return {
    questoes,
    acertos,
    erros: questoes - acertos,
    taxaAcerto: questoes ? (acertos / questoes) * 100 : null,
    taxaErro: questoes ? ((questoes - acertos) / questoes) * 100 : null,
    minutos: registros.reduce((s, r) => s + (r.tempoMinutos ?? 0), 0),
  }
}

export interface Desempenho extends Resumo {
  chave: string
  rotulo: string
}

/** Desempenho agrupado (por nome normalizado), do maior volume de questões para o menor. */
export function desempenhoPor(registros: RegistroBase[], rotuloDe: (r: RegistroBase) => string | undefined): Desempenho[] {
  const grupos = new Map<string, { rotulo: string; itens: RegistroBase[] }>()
  for (const r of registros) {
    const rotulo = rotuloDe(r)?.trim()
    if (!rotulo) continue
    const chave = normalizarTexto(rotulo)
    const g = grupos.get(chave) ?? { rotulo, itens: [] }
    g.itens.push(r)
    grupos.set(chave, g)
  }
  return [...grupos]
    .map(([chave, g]) => ({ chave, rotulo: g.rotulo, ...resumir(g.itens) }))
    .sort((a, b) => b.questoes - a.questoes)
}

/** Evolução semanal (semana começando na segunda-feira), só com semanas que têm registros. */
export function evolucaoSemanal(registros: RegistroBase[]): Array<{ semana: string; rotulo: string } & Resumo> {
  const grupos = new Map<string, RegistroBase[]>()
  for (const r of registros) {
    const semana = format(startOfWeek(parseISO(r.data), { weekStartsOn: 1 }), 'yyyy-MM-dd')
    grupos.set(semana, [...(grupos.get(semana) ?? []), r])
  }
  return [...grupos]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([semana, itens]) => ({ semana, rotulo: format(parseISO(semana), 'dd/MM'), ...resumir(itens) }))
}

/** Taxa de erro por mês (para o caderno de erros). */
export function taxaErroMensal(registros: RegistroBase[]): Array<{ mes: string; taxaErro: number }> {
  const grupos = new Map<string, RegistroBase[]>()
  for (const r of registros) grupos.set(r.data.slice(0, 7), [...(grupos.get(r.data.slice(0, 7)) ?? []), r])
  return [...grupos]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, itens]) => ({ mes, taxaErro: resumir(itens).taxaErro ?? 0 }))
}

export function noPeriodo<T extends { data: string }>(lista: T[], inicio?: string, fim?: string): T[] {
  return lista.filter((r) => (!inicio || r.data >= inicio) && (!fim || r.data <= fim))
}

export function formatarTaxa(v: number | null): string {
  return v === null ? '—' : `${Math.round(v)}%`
}
