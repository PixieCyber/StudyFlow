import { addDays, addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { diaLocal } from './painel'

/**
 * Agenda integrada. Os itens vêm só de registros reais (aulas do cronograma, atividades da faculdade,
 * sessões de estudo e eventos próprios) e são calculados na hora: nada é copiado para outra tabela,
 * então editar a origem atualiza o calendário.
 */

export type OrigemItem = 'aula' | 'atividade' | 'sessao' | 'evento'
/** Grupos usados nos filtros e nas cores. */
export type GrupoItem = 'estudo' | 'prova' | 'prazo' | 'pessoal'

export interface ItemCalendario {
  /** Único no calendário (inclui a data, pois eventos recorrentes repetem o id). */
  chave: string
  origem: OrigemItem
  grupo: GrupoItem
  titulo: string
  /** yyyy-MM-dd local */
  dia: string
  /** HH:mm local; ausente em itens de dia inteiro ou sem horário */
  hora?: string
  detalhe?: string
  /** Rota do app onde o item pode ser aberto/editado */
  link: string
  concluido?: boolean
  /** Só para origem 'evento': id do registro (para editar/excluir) */
  eventoId?: string
}

export const rotuloGrupo: Record<GrupoItem, string> = { estudo: 'Estudo', prova: 'Provas', prazo: 'Prazos', pessoal: 'Pessoal' }

export const rotuloCategoriaEvento: Record<string, string> = {
  aula: 'Aula', sessao_estudo: 'Sessão de estudo', revisao: 'Revisão', prova: 'Prova', simulado: 'Simulado', trabalho: 'Trabalho', meta: 'Meta', pessoal: 'Pessoal',
}

export const grupoDaCategoria = (c: string): GrupoItem =>
  c === 'prova' || c === 'simulado' ? 'prova' : c === 'trabalho' ? 'prazo' : c === 'pessoal' || c === 'meta' ? 'pessoal' : 'estudo'

const horaLocal = (iso: string) => format(new Date(iso), 'HH:mm')

// ------------------------------------------------------------ recorrência

export type Frequencia = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
export interface Recorrencia { freq: Frequencia; ate?: string }

/** Lê o subconjunto de RRULE que o app grava: `FREQ=WEEKLY` e, opcionalmente, `UNTIL=yyyyMMdd`. Outra coisa vira null. */
export function lerRecorrencia(regra?: string | null): Recorrencia | null {
  if (!regra) return null
  const partes = new Map(regra.split(';').map((p) => p.split('=') as [string, string]))
  const freq = partes.get('FREQ')
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') return null
  const u = partes.get('UNTIL')
  const ate = u && /^\d{8}$/.test(u) ? `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}` : undefined
  return { freq, ate }
}

export function escreverRecorrencia(r: Recorrencia | null): string | undefined {
  if (!r) return undefined
  return `FREQ=${r.freq}${r.ate ? `;UNTIL=${r.ate.replaceAll('-', '')}` : ''}`
}

const avancar = { DAILY: addDays, WEEKLY: addWeeks, MONTHLY: addMonths, YEARLY: addYears } as const

/** Datas (yyyy-MM-dd) em que o evento ocorre dentro de [de, ate]. Máx. 800 ocorrências por consulta. */
export function ocorrencias(inicioISO: string, regra: string | undefined, de: string, ate: string): string[] {
  const primeiro = diaLocal(inicioISO)
  const r = lerRecorrencia(regra)
  if (!r) return primeiro >= de && primeiro <= ate ? [primeiro] : []
  const limite = r.ate && r.ate < ate ? r.ate : ate
  const base = parseISO(primeiro)
  const saida: string[] = []
  for (let i = 0; i < 5000 && saida.length < 800; i++) {
    // Soma sempre a partir da base: evita que 31/01 +1 mês vire 28/02 e "arraste" os meses seguintes.
    const d = format(avancar[r.freq](base, i), 'yyyy-MM-dd')
    if (d > limite) break
    if (d >= de) saida.push(d)
  }
  return saida
}

// ------------------------------------------------------------ montagem

interface Fontes {
  aulas: Array<{ id: string; concursoId: string; titulo: string; dataPrevista?: string; status: string }>
  concursos: Array<{ id: string; nome: string }>
  atividades: Array<{ id: string; cursoId: string; disciplinaCursoId: string; tipo: 'aula' | 'trabalho' | 'prova'; titulo: string; prazo?: string; concluida: boolean }>
  cursos: Array<{ id: string; nome: string }>
  disciplinasCurso: Array<{ id: string; nome: string }>
  sessoes: Array<{ id: string; inicio: string; duracaoSegundos: number; categoria: string }>
  eventos: Array<{ id: string; titulo: string; inicio: string; diaInteiro: boolean; categoria: string; recorrencia?: string; observacoes?: string }>
}

const grupoAtividade = { aula: 'estudo', trabalho: 'prazo', prova: 'prova' } as const
const rotuloAtividade = { aula: 'Aula', trabalho: 'Trabalho', prova: 'Prova' } as const

/** Todos os itens de [de, ate] (yyyy-MM-dd, inclusive), ordenados por dia e hora. */
export function itensDoPeriodo(f: Fontes, de: string, ate: string): ItemCalendario[] {
  const nomeConcurso = new Map(f.concursos.map((c) => [c.id, c.nome]))
  const nomeCurso = new Map(f.cursos.map((c) => [c.id, c.nome]))
  const nomeDisc = new Map(f.disciplinasCurso.map((d) => [d.id, d.nome]))
  const itens: ItemCalendario[] = []

  for (const a of f.aulas) {
    if (!a.dataPrevista || a.dataPrevista < de || a.dataPrevista > ate) continue
    itens.push({ chave: `aula-${a.id}`, origem: 'aula', grupo: 'estudo', titulo: a.titulo, dia: a.dataPrevista, detalhe: nomeConcurso.get(a.concursoId) ?? 'Concurso', link: `/concursos/${a.concursoId}?aba=cronogramas`, concluido: a.status === 'concluida' })
  }
  for (const a of f.atividades) {
    if (!a.prazo) continue
    const dia = diaLocal(a.prazo)
    if (dia < de || dia > ate) continue
    itens.push({ chave: `atividade-${a.id}`, origem: 'atividade', grupo: grupoAtividade[a.tipo], titulo: a.titulo, dia, hora: horaLocal(a.prazo), detalhe: `${rotuloAtividade[a.tipo]} · ${nomeCurso.get(a.cursoId) ?? 'Curso'} › ${nomeDisc.get(a.disciplinaCursoId) ?? ''}`, link: `/faculdade/${a.cursoId}`, concluido: a.concluida })
  }
  for (const s of f.sessoes) {
    const dia = diaLocal(s.inicio)
    if (dia < de || dia > ate) continue
    itens.push({ chave: `sessao-${s.id}`, origem: 'sessao', grupo: 'estudo', titulo: 'Sessão de estudo', dia, hora: horaLocal(s.inicio), detalhe: `${Math.max(1, Math.round(s.duracaoSegundos / 60))} min`, link: '/pomodoro', concluido: true })
  }
  for (const e of f.eventos) {
    for (const dia of ocorrencias(e.inicio, e.recorrencia, de, ate)) {
      itens.push({ chave: `evento-${e.id}-${dia}`, origem: 'evento', grupo: grupoDaCategoria(e.categoria), titulo: e.titulo, dia, hora: e.diaInteiro ? undefined : horaLocal(e.inicio), detalhe: rotuloCategoriaEvento[e.categoria] ?? e.categoria, link: '/calendario', eventoId: e.id })
    }
  }
  return itens.sort((a, b) => a.dia.localeCompare(b.dia) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.titulo.localeCompare(b.titulo, 'pt-BR'))
}

/**
 * Eventos próprios que começam nos próximos `minutos` e têm lembrete: devolve os que já devem avisar
 * (início − lembrete ≤ agora < início). Só vale para eventos com horário.
 */
export function lembretesDevidos(
  eventos: Array<{ id: string; titulo: string; inicio: string; diaInteiro: boolean; recorrencia?: string; lembreteMinutosAntes?: number }>,
  agora: Date,
): Array<{ chave: string; titulo: string; inicio: Date }> {
  const saida: Array<{ chave: string; titulo: string; inicio: Date }> = []
  const hoje = format(agora, 'yyyy-MM-dd')
  for (const e of eventos) {
    if (e.lembreteMinutosAntes === undefined || e.diaInteiro) continue
    const hora = new Date(e.inicio)
    for (const dia of ocorrencias(e.inicio, e.recorrencia, hoje, format(addDays(agora, 1), 'yyyy-MM-dd'))) {
      const inicio = new Date(`${dia}T${format(hora, 'HH:mm')}:00`)
      const aviso = new Date(inicio.getTime() - e.lembreteMinutosAntes * 60_000)
      if (agora >= aviso && agora < inicio) saida.push({ chave: `${e.id}-${dia}`, titulo: e.titulo, inicio })
    }
  }
  return saida
}
