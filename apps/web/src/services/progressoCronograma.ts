import type { Progresso } from './progresso'

export type StatusAula = 'nao_iniciada' | 'em_andamento' | 'concluida'

export interface AulaBase {
  moduloDisciplinaId: string
  status: StatusAula
  duracaoMinutos?: number
}

export interface ProgressoAulas extends Progresso {
  minutosPrevistos: number
  minutosConcluidos: number
}

/** Progresso = aulas concluídas ÷ aulas cadastradas. Também soma a duração estimada. */
export function progressoAulas(aulas: AulaBase[]): ProgressoAulas {
  const concluidas = aulas.filter((a) => a.status === 'concluida')
  const soma = (lista: AulaBase[]) => lista.reduce((t, a) => t + (a.duracaoMinutos ?? 0), 0)
  return {
    total: aulas.length,
    concluidos: concluidas.length,
    percentual: aulas.length ? (concluidas.length / aulas.length) * 100 : 0,
    minutosPrevistos: soma(aulas),
    minutosConcluidos: soma(concluidas),
  }
}

/** Progresso por disciplina do módulo (chave = moduloDisciplinaId). */
export function progressoPorModuloDisciplina(aulas: AulaBase[]): Map<string, ProgressoAulas> {
  const grupos = new Map<string, AulaBase[]>()
  for (const a of aulas) grupos.set(a.moduloDisciplinaId, [...(grupos.get(a.moduloDisciplinaId) ?? []), a])
  return new Map([...grupos].map(([k, v]) => [k, progressoAulas(v)]))
}

/** Progresso de cada módulo, a partir das disciplinas que pertencem a ele. */
export function progressoPorModulo(
  aulas: AulaBase[],
  moduloDisciplinas: Array<{ id: string; moduloId: string }>,
): Map<string, ProgressoAulas> {
  const moduloDe = new Map(moduloDisciplinas.map((md) => [md.id, md.moduloId]))
  const grupos = new Map<string, AulaBase[]>()
  for (const md of moduloDisciplinas) if (!grupos.has(md.moduloId)) grupos.set(md.moduloId, [])
  for (const a of aulas) {
    const m = moduloDe.get(a.moduloDisciplinaId)
    if (m) grupos.get(m)!.push(a)
  }
  return new Map([...grupos].map(([k, v]) => [k, progressoAulas(v)]))
}

export function formatarHoras(minutos: number): string {
  if (!minutos) return '0 h'
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
