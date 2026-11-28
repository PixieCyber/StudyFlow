/**
 * Máquina de estados do Pomodoro. Tudo é calculado a partir de carimbos de tempo (epoch em ms),
 * nunca contando "ticks": se a aba ficar em segundo plano ou o aplicativo for fechado, o tempo continua certo.
 * Funções puras: quem chama passa `agora`.
 */

export type Fase = 'foco' | 'pausa' | 'pausaLonga'
export type Status = 'pronto' | 'rodando' | 'pausado'
export type Categoria = 'concurso' | 'faculdade' | 'curso' | 'idioma' | 'outro'

export interface Vinculo {
  categoria: Categoria
  concursoId: string | null
  editalId: string | null
  disciplinaId: string | null
  topicoId: string | null
  cursoId: string | null
  idiomaId: string | null
}

export const VINCULO_VAZIO: Vinculo = {
  categoria: 'outro',
  concursoId: null,
  editalId: null,
  disciplinaId: null,
  topicoId: null,
  cursoId: null,
  idiomaId: null,
}

export interface ConfigPomodoro {
  focoMinutos: number
  pausaMinutos: number
  pausaLongaMinutos: number
  ciclosAtePausaLonga: number
}

export const CONFIG_PADRAO: ConfigPomodoro = { focoMinutos: 25, pausaMinutos: 5, pausaLongaMinutos: 15, ciclosAtePausaLonga: 4 }

export interface PausaManual {
  inicio: number
  fim: number | null
}

export interface EstadoPomodoro {
  fase: Fase
  status: Status
  /** Duração total da fase atual. */
  duracaoMs: number
  /** Tempo corrido até a última retomada (não conta o tempo pausado). */
  decorridoMs: number
  /** Quando a fase voltou a correr pela última vez (null se não está rodando). */
  retomadoEm: number | null
  /** Quando a fase começou de fato (início da sessão). */
  iniciadoEm: number | null
  pausas: PausaManual[]
  /** Focos completos desde a última pausa longa. */
  ciclosFeitos: number
  vinculo: Vinculo
}

export interface SessaoParaGravar {
  inicio: string
  fim: string
  duracaoSegundos: number
  pausas: Array<{ inicio: string; fim: string }>
  ciclosPomodoro: number
  vinculo: Vinculo
}

const min = (m: number) => m * 60_000
const iso = (ms: number) => new Date(ms).toISOString()

export const rotuloFase: Record<Fase, string> = { foco: 'Foco', pausa: 'Pausa curta', pausaLonga: 'Pausa longa' }

export function estadoInicial(config: ConfigPomodoro = CONFIG_PADRAO, vinculo: Vinculo = VINCULO_VAZIO, ciclosFeitos = 0): EstadoPomodoro {
  return { fase: 'foco', status: 'pronto', duracaoMs: min(config.focoMinutos), decorridoMs: 0, retomadoEm: null, iniciadoEm: null, pausas: [], ciclosFeitos, vinculo }
}

export function decorrido(e: EstadoPomodoro, agora: number): number {
  const corrido = e.status === 'rodando' && e.retomadoEm !== null ? Math.max(0, agora - e.retomadoEm) : 0
  return Math.min(e.duracaoMs, e.decorridoMs + corrido)
}

export const restante = (e: EstadoPomodoro, agora: number) => Math.max(0, e.duracaoMs - decorrido(e, agora))

/** A fase está rodando e o tempo acabou. */
export const terminou = (e: EstadoPomodoro, agora: number) => e.status === 'rodando' && restante(e, agora) === 0

/** Instante em que a fase termina, se continuar rodando (null fora do estado "rodando"). */
export function fimPrevisto(e: EstadoPomodoro): number | null {
  return e.status === 'rodando' && e.retomadoEm !== null ? e.retomadoEm + (e.duracaoMs - e.decorridoMs) : null
}

export function iniciar(e: EstadoPomodoro, agora: number): EstadoPomodoro {
  if (e.status !== 'pronto') return e
  return { ...e, status: 'rodando', retomadoEm: agora, iniciadoEm: agora, decorridoMs: 0, pausas: [] }
}

export function pausar(e: EstadoPomodoro, agora: number): EstadoPomodoro {
  if (e.status !== 'rodando') return e
  return {
    ...e,
    status: 'pausado',
    decorridoMs: decorrido(e, agora),
    retomadoEm: null,
    pausas: e.fase === 'foco' ? [...e.pausas, { inicio: agora, fim: null }] : e.pausas,
  }
}

export function retomar(e: EstadoPomodoro, agora: number): EstadoPomodoro {
  if (e.status !== 'pausado') return e
  const pausas = e.pausas.map((p, i) => (i === e.pausas.length - 1 && p.fim === null ? { ...p, fim: agora } : p))
  return { ...e, status: 'rodando', retomadoEm: agora, pausas }
}

function proximaFase(e: EstadoPomodoro, config: ConfigPomodoro, focoCompleto: boolean): EstadoPomodoro {
  if (e.fase !== 'foco') return { ...estadoInicial(config, e.vinculo, e.ciclosFeitos) }
  if (!focoCompleto) return { ...estadoInicial(config, e.vinculo, e.ciclosFeitos) }
  const ciclos = e.ciclosFeitos + 1
  const longa = ciclos >= config.ciclosAtePausaLonga
  return {
    ...e,
    fase: longa ? 'pausaLonga' : 'pausa',
    status: 'pronto',
    duracaoMs: min(longa ? config.pausaLongaMinutos : config.pausaMinutos),
    decorridoMs: 0,
    retomadoEm: null,
    iniciadoEm: null,
    pausas: [],
    ciclosFeitos: longa ? 0 : ciclos,
  }
}

/** Menor sessão que vale registrar quando o foco é encerrado antes do fim. */
export const MINIMO_SESSAO_SEGUNDOS = 60

/**
 * Encerra a fase atual. Devolve o novo estado e, se foi um foco com tempo suficiente, a sessão a gravar.
 * `completo`: o tempo acabou. Se foi encerrado antes (botão "Encerrar"), `completo` é false e só vira
 * sessão se passou de um minuto. Se o tempo já tinha acabado há um tempo (app fechado), o fim da sessão
 * é o instante em que o tempo acabou, não "agora".
 */
export function encerrarFase(
  e: EstadoPomodoro,
  agora: number,
  config: ConfigPomodoro,
  completo: boolean,
): { estado: EstadoPomodoro; sessao: SessaoParaGravar | null; focoCompleto: boolean } {
  let sessao: SessaoParaGravar | null = null
  if (e.fase === 'foco' && e.iniciadoEm !== null) {
    const fimReal = completo ? Math.min(agora, fimPrevisto(e) ?? agora) : agora
    const tempoMs = completo ? e.duracaoMs : decorrido(e, fimReal)
    const segundos = Math.round(tempoMs / 1000)
    if (completo || segundos >= MINIMO_SESSAO_SEGUNDOS) {
      sessao = {
        inicio: iso(e.iniciadoEm),
        fim: iso(Math.max(fimReal, e.iniciadoEm)),
        duracaoSegundos: segundos,
        pausas: e.pausas.map((p) => ({ inicio: iso(p.inicio), fim: iso(p.fim ?? fimReal) })),
        ciclosPomodoro: completo ? 1 : 0,
        vinculo: e.vinculo,
      }
    }
  }
  return { estado: proximaFase(e, config, completo && e.fase === 'foco'), sessao, focoCompleto: completo && e.fase === 'foco' }
}

/** Ajusta a duração da fase que ainda não começou às configurações atuais. Fase em andamento não muda. */
export function aplicarConfig(e: EstadoPomodoro, config: ConfigPomodoro): EstadoPomodoro {
  if (e.status !== 'pronto') return e
  const duracaoMs = min(e.fase === 'foco' ? config.focoMinutos : e.fase === 'pausa' ? config.pausaMinutos : config.pausaLongaMinutos)
  return duracaoMs === e.duracaoMs ? e : { ...e, duracaoMs }
}

/** Troca o vínculo (o que está sendo estudado). Só vale antes de iniciar o foco. */
export const vincular = (e: EstadoPomodoro, vinculo: Vinculo): EstadoPomodoro => ({ ...e, vinculo })

export function formatarRelogio(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Lê o estado guardado, descartando o que estiver fora do formato (nunca quebra o aplicativo). */
export function lerEstado(texto: string | null): EstadoPomodoro | null {
  if (!texto) return null
  try {
    const e = JSON.parse(texto) as Partial<EstadoPomodoro>
    const ok =
      (e.fase === 'foco' || e.fase === 'pausa' || e.fase === 'pausaLonga') &&
      (e.status === 'pronto' || e.status === 'rodando' || e.status === 'pausado') &&
      typeof e.duracaoMs === 'number' && typeof e.decorridoMs === 'number' && Array.isArray(e.pausas) &&
      typeof e.ciclosFeitos === 'number' && typeof e.vinculo === 'object' && e.vinculo !== null
    return ok ? { ...(e as EstadoPomodoro), vinculo: { ...VINCULO_VAZIO, ...e.vinculo } } : null
  } catch {
    return null
  }
}
