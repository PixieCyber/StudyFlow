import { z } from 'zod'
import { isoDate, isoDateTime } from './envelope'
import * as e from './enums'

const texto = z.string().trim().min(1, 'Obrigatório')
const opcional = z.string().trim().optional()
const ordem = z.number().int().min(0)
const id = z.uuid()

/** Estado do algoritmo SM-2, compartilhado por flashcards e vocabulário. */
const estadoRepeticao = {
  facilidade: z.number().min(1.3).default(2.5),
  intervaloDias: z.number().min(0).default(0),
  repeticoes: z.number().int().min(0).default(0),
  ultimaRevisao: isoDateTime.nullable().default(null),
  proximaRevisao: isoDateTime.nullable().default(null),
}

/**
 * Campos próprios de cada entidade (sem o envelope de sincronização).
 * A chave é o nome da entidade, usado como nome da tabela no IndexedDB e como `entity` no DynamoDB.
 */
export const entidades = {
  concurso: z.object({
    nome: texto,
    instituicao: texto,
    cargo: opcional,
    banca: opcional,
    dataProva: isoDate.optional(),
    situacao: e.situacaoConcurso.default('planejado'),
    arquivado: z.boolean().default(false),
    observacoes: opcional,
  }),
  edital: z.object({
    concursoId: id,
    nome: texto,
    ordem,
    observacoes: opcional,
  }),
  disciplina: z.object({
    concursoId: id,
    editalId: id,
    nome: texto,
    ordem,
  }),
  /** Assunto (parentId nulo) ou subassunto (parentId = id do assunto). */
  topico: z.object({
    concursoId: id,
    editalId: id,
    disciplinaId: id,
    parentId: id.nullable().default(null),
    nome: texto,
    ordem,
    status: e.statusTopico.default('nao_iniciado'),
  }),
  cronograma: z.object({
    concursoId: id,
    nome: texto,
    periodoInicio: isoDate.optional(),
    periodoFim: isoDate.optional(),
    observacoes: opcional,
  }),
  modulo: z.object({
    concursoId: id,
    cronogramaId: id,
    nome: texto,
    ordem,
    periodoInicio: isoDate.optional(),
    periodoFim: isoDate.optional(),
    cargaHorariaHoras: z.number().min(0).optional(),
    meta: opcional,
    observacoes: opcional,
  }),
  /** Disciplina dentro de um módulo: pode apontar para uma disciplina do edital ou ter nome livre. */
  moduloDisciplina: z.object({
    concursoId: id,
    moduloId: id,
    disciplinaId: id.nullable().default(null),
    nome: texto,
    ordem,
  }),
  aula: z.object({
    concursoId: id,
    moduloDisciplinaId: id,
    titulo: texto,
    descricao: opcional,
    duracaoMinutos: z.number().int().min(0).optional(),
    dataPrevista: isoDate.optional(),
    status: e.statusAula.default('nao_iniciada'),
    observacoes: opcional,
    link: z.url().optional(),
    ordem,
  }),
  erro: z.object({
    concursoId: id,
    disciplinaId: id.nullable().default(null),
    topicoId: id.nullable().default(null),
    enunciado: texto,
    alternativas: z.array(texto).default([]),
    respostaEscolhida: opcional,
    respostaCorreta: opcional,
    explicacao: opcional,
    banca: opcional,
    fonte: opcional,
    data: isoDate,
    motivo: e.motivoErro,
    observacoes: opcional,
    dificuldade: e.dificuldade.default('media'),
    situacaoRevisao: e.situacaoRevisaoErro.default('pendente'),
  }),
  /** Erros = total − acertos (não é gravado, para nunca ficar inconsistente). */
  registroQuestoes: z
    .object({
      concursoId: id,
      disciplinaId: id.nullable().default(null),
      topicoId: id.nullable().default(null),
      banca: opcional,
      fonte: opcional,
      data: isoDate,
      total: z.number().int().min(1),
      acertos: z.number().int().min(0),
      tempoMinutos: z.number().min(0).optional(),
    })
    .refine((v) => v.acertos <= v.total, { message: 'Acertos não podem passar do total', path: ['acertos'] }),
  baralho: z.object({
    nome: texto,
    concursoId: id.nullable().default(null),
    cursoId: id.nullable().default(null),
    idiomaId: id.nullable().default(null),
  }),
  flashcard: z.object({
    baralhoId: id,
    concursoId: id.nullable().default(null),
    disciplinaId: id.nullable().default(null),
    topicoId: id.nullable().default(null),
    banca: opcional,
    frente: texto,
    verso: texto,
    explicacao: opcional,
    tags: z.array(texto).default([]),
    dificuldade: e.dificuldade.default('media'),
    favorito: z.boolean().default(false),
    origemErroId: id.nullable().default(null),
    ...estadoRepeticao,
  }),
  revisao: z.object({
    flashcardId: id,
    data: isoDateTime,
    nota: e.notaRevisao,
    intervaloAnteriorDias: z.number().min(0),
    intervaloNovoDias: z.number().min(0),
    facilidadeNova: z.number().min(1.3),
  }),
  idioma: z.object({
    nome: texto,
    codigo: texto,
    personalizado: z.boolean().default(false),
    metaSemanalMinutos: z.number().int().min(0).optional(),
  }),
  vocabulo: z.object({
    idiomaId: id,
    palavra: texto,
    pronuncia: opcional,
    traducao: texto,
    exemplo: opcional,
    categoria: opcional,
    observacoes: opcional,
    dificuldade: e.dificuldade.default('media'),
    // Mandarim
    hanzi: opcional,
    pinyin: opcional,
    tom: z.number().int().min(0).max(5).optional(),
    radical: opcional,
    ...estadoRepeticao,
  }),
  notaIdioma: z.object({
    idiomaId: id,
    tipo: e.tipoNotaIdioma,
    titulo: texto,
    conteudo: z.string().default(''),
  }),
  curso: z.object({
    tipo: e.tipoCurso,
    nome: texto,
    instituicao: opcional,
    cargaHorariaHoras: z.number().min(0).optional(),
    observacoes: opcional,
  }),
  disciplinaCurso: z.object({
    cursoId: id,
    nome: texto,
    professor: opcional,
    semestre: opcional,
    cargaHorariaHoras: z.number().min(0).optional(),
    materiais: z.array(z.object({ titulo: texto, url: z.url() })).default([]),
    observacoes: opcional,
  }),
  atividade: z.object({
    cursoId: id,
    disciplinaCursoId: id,
    tipo: e.tipoAtividade,
    titulo: texto,
    prazo: isoDateTime.optional(),
    nota: z.number().min(0).optional(),
    notaMaxima: z.number().min(0).optional(),
    concluida: z.boolean().default(false),
    observacoes: opcional,
  }),
  evento: z.object({
    titulo: texto,
    inicio: isoDateTime,
    fim: isoDateTime.optional(),
    diaInteiro: z.boolean().default(false),
    categoria: e.categoriaEvento,
    /** Regra de recorrência no formato RRULE (RFC 5545). */
    recorrencia: opcional,
    lembreteMinutosAntes: z.number().int().min(0).optional(),
    observacoes: opcional,
  }),
  sessaoEstudo: z.object({
    inicio: isoDateTime,
    fim: isoDateTime,
    duracaoSegundos: z.number().int().min(0),
    pausas: z.array(z.object({ inicio: isoDateTime, fim: isoDateTime })).default([]),
    ciclosPomodoro: z.number().int().min(0).default(0),
    categoria: e.categoriaSessao,
    concursoId: id.nullable().default(null),
    editalId: id.nullable().default(null),
    disciplinaId: id.nullable().default(null),
    topicoId: id.nullable().default(null),
    cursoId: id.nullable().default(null),
    idiomaId: id.nullable().default(null),
    observacoes: opcional,
  }),
  meta: z.object({
    tipo: e.tipoMeta,
    valor: z.number().min(0),
    concursoId: id.nullable().default(null),
  }),
  /** Registro único (singleton) com as preferências da usuária. */
  configuracao: z.object({
    nomeExibicao: opcional,
    tema: e.tema.default('claro'),
    notificacoesLocais: z.boolean().default(true),
    pomodoro: z
      .object({
        focoMinutos: z.number().int().min(1).default(25),
        pausaMinutos: z.number().int().min(1).default(5),
        pausaLongaMinutos: z.number().int().min(1).default(15),
        ciclosAtePausaLonga: z.number().int().min(1).default(4),
      })
      .default({ focoMinutos: 25, pausaMinutos: 5, pausaLongaMinutos: 15, ciclosAtePausaLonga: 4 }),
    cardsDashboard: z.array(z.string()).default([]),
  }),
} as const

export type NomeEntidade = keyof typeof entidades
export const nomesEntidades = Object.keys(entidades) as NomeEntidade[]

/** Dados da entidade como gravados (com padrões já aplicados). */
export type DadosEntidade<N extends NomeEntidade> = z.output<(typeof entidades)[N]>
/** Dados aceitos na criação (padrões opcionais). */
export type EntradaEntidade<N extends NomeEntidade> = z.input<(typeof entidades)[N]>

/** Id fixo do registro único de configuração: aparelhos diferentes convergem para o mesmo registro. */
export const ID_CONFIGURACAO = '00000000-0000-4000-8000-000000000001'
