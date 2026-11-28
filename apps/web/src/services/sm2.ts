import { addDays, startOfDay } from 'date-fns'
import type { StudyFlowDB } from '@/database/db'
import { atualizarNaTransacao, criarNaTransacao, tabelaDe } from '@/database/operacoes'

/**
 * Repetição espaçada pelo algoritmo SM-2 (SuperMemo 2).
 *
 * As quatro notas do aplicativo viram a qualidade `q` (0 a 5) do SM-2:
 *   Errei = 2 · Difícil = 3 · Bom = 4 · Fácil = 5
 *
 * - Facilidade (EF): EF' = EF + (0,1 − (5 − q) · (0,08 + (5 − q) · 0,02)), nunca abaixo de 1,3.
 * - q < 3 (Errei): a sequência de acertos volta a zero e o cartão reaparece em 1 dia.
 * - q ≥ 3: 1ª repetição = 1 dia, 2ª = 6 dias, depois intervalo anterior × EF (arredondado).
 *   O intervalo sempre cresce pelo menos 1 dia em relação ao anterior, para que a nota
 *   "Fácil" nunca marque o cartão para antes do que "Bom".
 *
 * A próxima revisão é sempre a meia-noite local do dia calculado: o cartão fica "vencido"
 * desde o início desse dia, independentemente da hora em que foi estudado.
 */

export type NotaRevisao = 'errei' | 'dificil' | 'bom' | 'facil'

export const notas: NotaRevisao[] = ['errei', 'dificil', 'bom', 'facil']

export const rotuloNota: Record<NotaRevisao, string> = {
  errei: 'Errei',
  dificil: 'Difícil',
  bom: 'Bom',
  facil: 'Fácil',
}

const qualidade: Record<NotaRevisao, number> = { errei: 2, dificil: 3, bom: 4, facil: 5 }

export const FACILIDADE_INICIAL = 2.5
export const FACILIDADE_MINIMA = 1.3

export interface EstadoRepeticao {
  facilidade: number
  intervaloDias: number
  repeticoes: number
  ultimaRevisao: string | null
  proximaRevisao: string | null
}

export const ESTADO_NOVO: EstadoRepeticao = {
  facilidade: FACILIDADE_INICIAL,
  intervaloDias: 0,
  repeticoes: 0,
  ultimaRevisao: null,
  proximaRevisao: null,
}

const arredondar = (n: number) => Math.round(n * 100) / 100

/** Aplica uma nota e devolve o novo estado do cartão. Função pura: não grava nada. */
export function avaliar(estado: EstadoRepeticao, nota: NotaRevisao, agora: Date = new Date()): EstadoRepeticao {
  const q = qualidade[nota]
  const facilidade = arredondar(
    Math.max(FACILIDADE_MINIMA, estado.facilidade + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))),
  )

  let repeticoes: number
  let intervaloDias: number
  if (q < 3) {
    repeticoes = 0
    intervaloDias = 1
  } else {
    repeticoes = estado.repeticoes + 1
    if (repeticoes === 1) intervaloDias = 1
    else if (repeticoes === 2) intervaloDias = 6
    else intervaloDias = Math.max(estado.intervaloDias + 1, Math.round(estado.intervaloDias * facilidade))
  }

  return {
    facilidade,
    intervaloDias,
    repeticoes,
    ultimaRevisao: agora.toISOString(),
    proximaRevisao: addDays(startOfDay(agora), intervaloDias).toISOString(),
  }
}

/** Em quantos dias o cartão voltaria para cada nota (mostrado nos botões durante o estudo). */
export function previsaoIntervalos(estado: EstadoRepeticao, agora: Date = new Date()): Record<NotaRevisao, number> {
  return Object.fromEntries(notas.map((n) => [n, avaliar(estado, n, agora).intervaloDias])) as Record<NotaRevisao, number>
}

export function rotuloIntervalo(dias: number): string {
  if (dias <= 0) return 'hoje'
  if (dias === 1) return '1 dia'
  if (dias < 30) return `${dias} dias`
  if (dias < 365) {
    const meses = Math.round(dias / 30)
    return meses === 1 ? '1 mês' : `${meses} meses`
  }
  const anos = Math.round((dias / 365) * 10) / 10
  return `${String(anos).replace('.', ',')} anos`
}

export type SituacaoCartao = 'novo' | 'vencido' | 'em_dia'

/** Novo (nunca estudado), vencido (a revisão já chegou) ou em dia. */
export function situacaoCartao(proximaRevisao: string | null, agora: Date = new Date()): SituacaoCartao {
  if (!proximaRevisao) return 'novo'
  return new Date(proximaRevisao).getTime() <= agora.getTime() ? 'vencido' : 'em_dia'
}

/** Cartões para estudar agora: os novos e os vencidos. */
export const estaPendente = (proximaRevisao: string | null, agora: Date = new Date()) =>
  situacaoCartao(proximaRevisao, agora) !== 'em_dia'

/**
 * Grava a nota de um cartão: atualiza o estado SM-2 e acrescenta o registro no histórico de revisões,
 * tudo na mesma transação (ou grava as duas coisas, ou nenhuma).
 */
export function registrarRevisao(
  db: StudyFlowDB,
  flashcardId: string,
  nota: NotaRevisao,
  agora: Date = new Date(),
): Promise<EstadoRepeticao> {
  return db.transaction('rw', db.tables, async () => {
    const cartao = await tabelaDe(db, 'flashcard').get(flashcardId)
    if (!cartao || cartao.deletedAt) throw new Error('Flashcard não encontrado')
    const antes: EstadoRepeticao = {
      facilidade: Number(cartao.facilidade),
      intervaloDias: Number(cartao.intervaloDias),
      repeticoes: Number(cartao.repeticoes),
      ultimaRevisao: (cartao.ultimaRevisao as string | null) ?? null,
      proximaRevisao: (cartao.proximaRevisao as string | null) ?? null,
    }
    const depois = avaliar(antes, nota, agora)
    await atualizarNaTransacao(db, 'flashcard', flashcardId, { ...depois })
    await criarNaTransacao(db, 'revisao', {
      flashcardId,
      data: agora.toISOString(),
      nota,
      intervaloAnteriorDias: antes.intervaloDias,
      intervaloNovoDias: depois.intervaloDias,
      facilidadeNova: depois.facilidade,
    })
    return depois
  })
}
