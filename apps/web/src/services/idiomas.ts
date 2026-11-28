import { addDays, format, parseISO } from 'date-fns'
import type { StudyFlowDB } from '@/database/db'
import { atualizarNaTransacao, tabelaDe } from '@/database/operacoes'
import { diaLocal, inicioDaSemana } from './painel'
import { avaliar, situacaoCartao, type EstadoRepeticao, type NotaRevisao } from './sm2'

export const IDIOMAS_PADRAO = [
  { nome: 'Inglês', codigo: 'en' },
  { nome: 'Espanhol', codigo: 'es' },
  { nome: 'Francês', codigo: 'fr' },
  { nome: 'Italiano', codigo: 'it' },
  { nome: 'Alemão', codigo: 'de' },
  { nome: 'Japonês', codigo: 'ja' },
  { nome: 'Coreano', codigo: 'ko' },
  { nome: 'Mandarim', codigo: 'zh' },
] as const

/** Idiomas com campos de caracteres (hanzi, pinyin, tom, radical). */
export const ehMandarim = (codigo: string) => /^zh\b|^zh-/i.test(codigo.trim())

const VOZES: Record<string, string> = {
  en: 'en-US', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', pt: 'pt-BR',
}
/** Código de voz da Web Speech API (a pronúncia é falada pelo navegador, nada é gravado). */
export function codigoVoz(codigo: string): string {
  const c = codigo.trim()
  if (!c) return 'en-US'
  return c.includes('-') ? c : (VOZES[c.toLowerCase()] ?? c)
}

export const rotuloTom = ['Neutro', '1º tom (alto)', '2º tom (ascendente)', '3º tom (descendente-ascendente)', '4º tom (descendente)', '5º']

/** Cartão "maduro": já volta só depois de 3 semanas. */
export const INTERVALO_DOMINADO_DIAS = 21

export interface VocabuloBase extends EstadoRepeticao {
  categoria?: string
}

export function resumoVocabulos(vocs: VocabuloBase[], agora: Date = new Date()) {
  let novos = 0, vencidos = 0, aprendendo = 0, dominados = 0
  for (const v of vocs) {
    const s = situacaoCartao(v.proximaRevisao, agora)
    if (s === 'novo') novos += 1
    else if (v.intervaloDias >= INTERVALO_DOMINADO_DIAS) dominados += 1
    else aprendendo += 1
    if (s === 'vencido') vencidos += 1
  }
  return { total: vocs.length, novos, vencidos, aprendendo, dominados, pendentes: novos + vencidos }
}

export interface SessaoIdioma {
  inicio: string
  duracaoSegundos: number
}

/** Minutos estudados em cada uma das últimas `semanas` semanas (segunda a domingo), da mais antiga à atual. */
export function minutosPorSemana(sessoes: SessaoIdioma[], semanas: number, hoje: string): Array<{ inicio: string; minutos: number }> {
  const segundaAtual = parseISO(inicioDaSemana(hoje))
  const lista = Array.from({ length: semanas }, (_, i) => format(addDays(segundaAtual, -7 * (semanas - 1 - i)), 'yyyy-MM-dd'))
  const mapa = new Map(lista.map((d) => [d, 0]))
  for (const s of sessoes) {
    const semana = inicioDaSemana(diaLocal(s.inicio))
    if (mapa.has(semana)) mapa.set(semana, (mapa.get(semana) ?? 0) + s.duracaoSegundos)
  }
  return lista.map((d) => ({ inicio: d, minutos: Math.round((mapa.get(d) ?? 0) / 60) }))
}

/** Aplica a nota (SM-2) a uma palavra. Vocabulário não guarda histórico de revisões, só o estado. */
export function registrarRevisaoVocabulo(db: StudyFlowDB, id: string, nota: NotaRevisao, agora: Date = new Date()): Promise<EstadoRepeticao> {
  return db.transaction('rw', db.tables, async () => {
    const v = await tabelaDe(db, 'vocabulo').get(id)
    if (!v || v.deletedAt) throw new Error('Palavra não encontrada')
    const depois = avaliar({
      facilidade: Number(v.facilidade), intervaloDias: Number(v.intervaloDias), repeticoes: Number(v.repeticoes),
      ultimaRevisao: (v.ultimaRevisao as string | null) ?? null, proximaRevisao: (v.proximaRevisao as string | null) ?? null,
    }, nota, agora)
    await atualizarNaTransacao(db, 'vocabulo', id, { ...depois })
    return depois
  })
}
