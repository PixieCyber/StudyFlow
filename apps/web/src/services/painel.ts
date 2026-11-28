import { addDays, format, parseISO, startOfWeek } from 'date-fns'

/**
 * Números do Dashboard. Tudo aqui é calculado só a partir de registros que a usuária criou:
 * sem registro, o resultado é "vazio" (zero ou null), nunca um valor inventado.
 */

const dia = (d: Date) => format(d, 'yyyy-MM-dd')

/** Segunda-feira da semana de `hoje` (yyyy-MM-dd). A semana do aplicativo começa na segunda. */
export function inicioDaSemana(hoje: string): string {
  return dia(startOfWeek(parseISO(hoje), { weekStartsOn: 1 }))
}

/** Data local (yyyy-MM-dd) de um instante ISO, para agrupar revisões e sessões por dia. */
export function diaLocal(iso: string): string {
  return dia(new Date(iso))
}

/**
 * Dias seguidos com atividade real, contando até hoje.
 * Se hoje ainda não tem atividade, a sequência de ontem continua valendo (ainda dá tempo de mantê-la).
 */
export function sequenciaDias(diasComAtividade: Iterable<string>, hoje: string): { atual: number; melhor: number } {
  const dias = new Set(diasComAtividade)
  if (dias.size === 0) return { atual: 0, melhor: 0 }

  let atual = 0
  let cursor = parseISO(hoje)
  if (!dias.has(dia(cursor))) cursor = addDays(cursor, -1)
  while (dias.has(dia(cursor))) {
    atual += 1
    cursor = addDays(cursor, -1)
  }

  const ordenados = [...dias].sort()
  let melhor = 1
  let corrente = 1
  for (let i = 1; i < ordenados.length; i += 1) {
    const esperado = dia(addDays(parseISO(ordenados[i - 1]), 1))
    corrente = ordenados[i] === esperado ? corrente + 1 : 1
    melhor = Math.max(melhor, corrente)
  }
  return { atual, melhor }
}

export interface SessaoBase {
  inicio: string
  duracaoSegundos: number
}

/** Segundos estudados hoje e na semana corrente, somando as sessões registradas. */
export function segundosEstudados(sessoes: SessaoBase[], hoje: string): { hoje: number; semana: number } {
  const semana = inicioDaSemana(hoje)
  let h = 0
  let s = 0
  for (const sessao of sessoes) {
    const d = diaLocal(sessao.inicio)
    if (d === hoje) h += sessao.duracaoSegundos
    if (d >= semana && d <= hoje) s += sessao.duracaoSegundos
  }
  return { hoje: h, semana: s }
}

export function formatarDuracao(segundos: number): string {
  const minutos = Math.round(segundos / 60)
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`
}

/** Dias que faltam para uma data (0 = hoje). Negativo se já passou. */
export function diasAte(data: string, hoje: string): number {
  const ms = parseISO(data).getTime() - parseISO(hoje).getTime()
  return Math.round(ms / 86_400_000)
}

export function rotuloPrazo(dias: number): string {
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'amanhã'
  if (dias < 0) return `há ${-dias} dias`
  return `em ${dias} dias`
}
