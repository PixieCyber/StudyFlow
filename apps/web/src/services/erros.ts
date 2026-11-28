import { format, parseISO } from 'date-fns'
import type { StudyFlowDB } from '@/database/db'
import { criarNaTransacao, tabelaDe } from '@/database/operacoes'
import { normalizarTexto } from '@/utils/texto'

export const rotuloMotivo = {
  falta_conhecimento: 'Falta de conhecimento',
  interpretacao: 'Interpretação',
  desatencao: 'Desatenção',
  confusao_conceitos: 'Confusão entre conceitos',
  falta_tempo: 'Falta de tempo',
  erro_calculo: 'Erro de cálculo',
  memorizacao_insuficiente: 'Memorização insuficiente',
} as const
export type Motivo = keyof typeof rotuloMotivo

export interface ErroBase {
  disciplinaId: string | null
  topicoId: string | null
  banca?: string
  motivo: Motivo
  data: string
}

export interface Contagem {
  chave: string
  rotulo: string
  total: number
}

/**
 * Agrupa e conta, do maior para o menor. A chave é o nome normalizado: "Português" do Edital 1
 * e do Edital 2 somam juntos, porque para o caderno de erros a matéria é a mesma.
 */
function contar<T>(itens: T[], rotuloDe: (item: T) => string | undefined): Contagem[] {
  const mapa = new Map<string, Contagem>()
  for (const item of itens) {
    const rotulo = rotuloDe(item)?.trim()
    if (!rotulo) continue
    const chave = normalizarTexto(rotulo)
    const atual = mapa.get(chave)
    if (atual) atual.total += 1
    else mapa.set(chave, { chave, rotulo, total: 1 })
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
}

export interface IndicadoresErros {
  total: number
  porDisciplina: Contagem[]
  porAssunto: Contagem[]
  porBanca: Contagem[]
  porMotivo: Contagem[]
  /** Assuntos com 2 ou mais erros. */
  recorrentes: Contagem[]
  porMes: Array<{ mes: string; erros: number }>
}

export function indicadoresErros(
  erros: ErroBase[],
  nomes: { disciplina: Map<string, string>; topico: Map<string, string> },
): IndicadoresErros {
  const porAssunto = contar(erros, (e) => (e.topicoId ? nomes.topico.get(e.topicoId) : undefined))
  const meses = new Map<string, number>()
  for (const e of erros) {
    const mes = e.data.slice(0, 7)
    meses.set(mes, (meses.get(mes) ?? 0) + 1)
  }
  return {
    total: erros.length,
    porDisciplina: contar(erros, (e) => (e.disciplinaId ? nomes.disciplina.get(e.disciplinaId) : undefined)),
    porAssunto,
    porBanca: contar(erros, (e) => e.banca),
    porMotivo: contar(erros, (e) => rotuloMotivo[e.motivo]),
    recorrentes: porAssunto.filter((c) => c.total >= 2),
    porMes: [...meses].sort(([a], [b]) => a.localeCompare(b)).map(([mes, n]) => ({ mes, erros: n })),
  }
}

export function rotuloMes(mes: string): string {
  return format(parseISO(`${mes}-01`), 'MMM/yy')
}

const LETRAS = 'ABCDEFGHIJ'
export const letra = (i: number) => LETRAS[i] ?? String(i + 1)

/**
 * Cria um flashcard a partir de um erro, no baralho do concurso (criado na primeira vez).
 * Se já existe um flashcard ligado a este erro, devolve o existente em vez de duplicar.
 */
export function criarFlashcardDeErro(db: StudyFlowDB, erroId: string): Promise<{ id: string; jaExistia: boolean }> {
  return db.transaction('rw', db.tables, async () => {
    const erro = await tabelaDe(db, 'erro').get(erroId)
    if (!erro || erro.deletedAt) throw new Error('Erro não encontrado')
    const existente = (await tabelaDe(db, 'flashcard').filter((f) => f.origemErroId === erroId && !f.deletedAt).first())
    if (existente) return { id: existente.id, jaExistia: true }

    const concursoId = String(erro.concursoId)
    const concurso = await tabelaDe(db, 'concurso').get(concursoId)
    let baralho = (await tabelaDe(db, 'baralho').where('concursoId').equals(concursoId).toArray()).find((b) => !b.deletedAt)
    if (!baralho) {
      baralho = await criarNaTransacao(db, 'baralho', { nome: String(concurso?.nome ?? 'Concurso'), concursoId })
    }

    const alternativas = (erro.alternativas as string[]) ?? []
    const frente = [String(erro.enunciado), ...alternativas.map((a, i) => `${letra(i)}) ${a}`)].join('\n')
    const resposta = erro.respostaCorreta ? `Resposta: ${String(erro.respostaCorreta)}` : 'Resposta não registrada'
    const flashcard = await criarNaTransacao(db, 'flashcard', {
      baralhoId: baralho.id,
      concursoId,
      disciplinaId: erro.disciplinaId ?? null,
      topicoId: erro.topicoId ?? null,
      banca: erro.banca,
      frente,
      verso: resposta,
      explicacao: erro.explicacao,
      dificuldade: erro.dificuldade,
      origemErroId: erro.id,
    })
    return { id: flashcard.id, jaExistia: false }
  })
}
