/**
 * Cálculo de progresso dos editais. Funções puras: recebem os registros visíveis (sem excluídos).
 *
 * Regras:
 * - Só as FOLHAS contam: um assunto com subassuntos é medido pelos subassuntos; sem subassuntos,
 *   conta ele mesmo. Assim nada é contado duas vezes.
 * - "Concluído" e "Revisar" contam como estudados ("Revisar" = já estudado, marcado para revisão).
 * - Cada edital tem progresso próprio. O progresso geral do concurso é a média dos editais que têm
 *   conteúdo (cada edital pesa igual), pois editais diferentes podem repetir as mesmas matérias.
 */

export type StatusTopico = 'nao_iniciado' | 'em_andamento' | 'concluido' | 'revisar'

export interface TopicoBase {
  id: string
  disciplinaId: string
  editalId: string
  parentId: string | null
  status: StatusTopico
}

export interface Progresso {
  concluidos: number
  total: number
  /** 0 a 100 */
  percentual: number
}

const ESTUDADOS: ReadonlySet<StatusTopico> = new Set(['concluido', 'revisar'])

export function estaEstudado(status: StatusTopico): boolean {
  return ESTUDADOS.has(status)
}

export function calcular(itens: Array<{ status: StatusTopico }>): Progresso {
  const total = itens.length
  const concluidos = itens.filter((t) => estaEstudado(t.status)).length
  return { concluidos, total, percentual: total ? (concluidos / total) * 100 : 0 }
}

/** Tópicos que não têm subassuntos (as unidades que realmente são estudadas). */
export function folhas<T extends TopicoBase>(topicos: T[]): T[] {
  const ids = new Set(topicos.map((t) => t.id))
  const comFilhos = new Set(
    topicos.filter((t) => t.parentId && ids.has(t.parentId)).map((t) => t.parentId as string),
  )
  return topicos.filter((t) => !comFilhos.has(t.id))
}

export function subassuntosDe<T extends TopicoBase>(assuntoId: string, topicos: T[]): T[] {
  return topicos.filter((t) => t.parentId === assuntoId)
}

/** Progresso de um tópico: subassunto ou assunto sem filhos = 0% ou 100%; assunto com filhos = pelos filhos. */
export function progressoTopico(topico: TopicoBase, topicos: TopicoBase[]): Progresso {
  const subs = subassuntosDe(topico.id, topicos)
  return calcular(subs.length ? subs : [topico])
}

/**
 * Status exibido de um assunto com subassuntos, derivado dos filhos:
 * todos estudados → Concluído (ou Revisar, se algum pede revisão); algum começado → Em andamento.
 */
export function statusDerivado(topico: TopicoBase, topicos: TopicoBase[]): StatusTopico {
  const subs = subassuntosDe(topico.id, topicos)
  if (!subs.length) return topico.status
  if (subs.every((s) => estaEstudado(s.status))) {
    return subs.some((s) => s.status === 'revisar') ? 'revisar' : 'concluido'
  }
  return subs.some((s) => s.status !== 'nao_iniciado') ? 'em_andamento' : 'nao_iniciado'
}

function agrupar<T extends TopicoBase>(topicos: T[], chave: (t: T) => string): Map<string, Progresso> {
  const grupos = new Map<string, T[]>()
  for (const t of folhas(topicos)) {
    const k = chave(t)
    grupos.set(k, [...(grupos.get(k) ?? []), t])
  }
  return new Map([...grupos].map(([k, lista]) => [k, calcular(lista)]))
}

export function progressoPorDisciplina(topicos: TopicoBase[]): Map<string, Progresso> {
  return agrupar(topicos, (t) => t.disciplinaId)
}

export function progressoPorEdital(topicos: TopicoBase[]): Map<string, Progresso> {
  return agrupar(topicos, (t) => t.editalId)
}

export const VAZIO: Progresso = { concluidos: 0, total: 0, percentual: 0 }

export interface ProgressoConcurso {
  percentual: number
  /** Editais que já têm assuntos cadastrados (só eles entram na média). */
  editaisComConteudo: number
}

export function progressoConcurso(progressosEditais: Progresso[]): ProgressoConcurso {
  const comConteudo = progressosEditais.filter((p) => p.total > 0)
  const soma = comConteudo.reduce((acc, p) => acc + p.percentual, 0)
  return {
    percentual: comConteudo.length ? soma / comConteudo.length : 0,
    editaisComConteudo: comConteudo.length,
  }
}

export function formatarPercentual(valor: number): string {
  return `${Math.round(valor)}%`
}
