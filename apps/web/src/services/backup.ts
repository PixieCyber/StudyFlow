import { entidades, isoDateTime, nomesEntidades, type NomeEntidade } from '@studyflow/shared'
import { z } from 'zod'
import type { StudyFlowDB } from '@/database/db'
import { extrairDados, restaurarNaTransacao, tabelaDe } from '@/database/operacoes'

/**
 * Backup e restauração. O arquivo é JSON puro com todos os registros ativos (excluídos não entram) e
 * não contém credenciais nem estado de sincronização. Restaurar nunca sobrescreve sem avisar:
 * registros que já existem e são diferentes ficam de fora, a menos que a usuária escolha substituir.
 */

export const FORMATO_BACKUP = 1

export interface ArquivoBackup {
  app: 'studyflow'
  formato: number
  exportadoEm: string
  entidades: Partial<Record<NomeEntidade, Array<Record<string, unknown>>>>
}

export const rotuloEntidade: Record<NomeEntidade, string> = {
  concurso: 'Concursos', edital: 'Editais', disciplina: 'Disciplinas', topico: 'Assuntos', cronograma: 'Cronogramas',
  modulo: 'Módulos', moduloDisciplina: 'Disciplinas dos módulos', aula: 'Aulas', erro: 'Caderno de erros',
  registroQuestoes: 'Questões resolvidas', baralho: 'Baralhos', flashcard: 'Flashcards', revisao: 'Revisões de flashcards',
  idioma: 'Idiomas', vocabulo: 'Vocabulário', notaIdioma: 'Notas de idiomas', curso: 'Cursos e faculdade',
  disciplinaCurso: 'Disciplinas de cursos', atividade: 'Trabalhos e provas', evento: 'Eventos do calendário',
  sessaoEstudo: 'Sessões de estudo', meta: 'Metas', configuracao: 'Configurações',
}

export async function exportarBackup(db: StudyFlowDB, agora: Date = new Date()): Promise<ArquivoBackup> {
  const resultado: ArquivoBackup['entidades'] = {}
  await db.transaction('r', db.tables, async () => {
    for (const nome of nomesEntidades) {
      const ativos = await tabelaDe(db, nome).filter((r) => !r.deletedAt).toArray()
      if (!ativos.length) continue
      resultado[nome] = ativos
        .map((r) => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, ...extrairDados(r) }))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    }
  })
  return { app: 'studyflow', formato: FORMATO_BACKUP, exportadoEm: agora.toISOString(), entidades: resultado }
}

export const nomeArquivo = (extensao: string, agora: Date = new Date(), sufixo = 'backup') =>
  `studyflow-${sufixo}-${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}.${extensao}`

// ---------------------------------------------------------------- restauração

const cabecalho = z.object({ id: z.uuid(), createdAt: isoDateTime, updatedAt: isoDateTime })

/** JSON com chaves em ordem fixa, para comparar dois registros. */
function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`
  if (valor && typeof valor === 'object') {
    const o = valor as Record<string, unknown>
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(',')}}`
  }
  return JSON.stringify(valor ?? null)
}

type Acao = 'novo' | 'igual' | 'diferente' | 'excluido-aqui'

export interface ItemAnalise {
  entidade: NomeEntidade
  id: string
  createdAt: string
  updatedAt: string
  dados: Record<string, unknown>
  acao: Acao
}

export interface Analise {
  itens: ItemAnalise[]
  porEntidade: Array<{ entidade: NomeEntidade; novos: number; iguais: number; diferentes: number; excluidosAqui: number; invalidos: number }>
  ignoradas: string[]
  totais: { novos: number; iguais: number; diferentes: number; excluidosAqui: number; invalidos: number }
}

export class BackupInvalido extends Error {}

/** Lê o arquivo e compara com o que já existe aqui. Não grava nada. */
export async function analisarBackup(db: StudyFlowDB, texto: string): Promise<Analise> {
  let bruto: unknown
  try {
    bruto = JSON.parse(texto)
  } catch {
    throw new BackupInvalido('O arquivo não é um JSON válido.')
  }
  const arquivo = bruto as Partial<ArquivoBackup>
  if (!arquivo || arquivo.app !== 'studyflow' || typeof arquivo.entidades !== 'object' || arquivo.entidades === null) {
    throw new BackupInvalido('Este arquivo não é um backup do StudyFlow.')
  }
  if (typeof arquivo.formato !== 'number' || arquivo.formato > FORMATO_BACKUP) {
    throw new BackupInvalido('Este backup foi gerado por uma versão mais nova do StudyFlow. Atualize o aplicativo e tente de novo.')
  }

  const itens: ItemAnalise[] = []
  const porEntidade: Analise['porEntidade'] = []
  const ignoradas = Object.keys(arquivo.entidades).filter((k) => !(k in entidades))

  for (const nome of nomesEntidades) {
    const lista = (arquivo.entidades as Record<string, unknown>)[nome]
    if (lista === undefined) continue
    const linha = { entidade: nome, novos: 0, iguais: 0, diferentes: 0, excluidosAqui: 0, invalidos: 0 }
    if (!Array.isArray(lista)) {
      linha.invalidos = 1
      porEntidade.push(linha)
      continue
    }
    const locais = new Map((await tabelaDe(db, nome).bulkGet(lista.map((r) => (r && typeof r === 'object' ? String((r as { id?: unknown }).id) : '')))).map((r, i) => [i, r]))
    lista.forEach((registro, i) => {
      const cab = cabecalho.safeParse(registro)
      const { id: _i, createdAt: _c, updatedAt: _u, ...resto } = (registro ?? {}) as Record<string, unknown>
      const dados = cab.success ? entidades[nome].safeParse(resto) : null
      if (!cab.success || !dados?.success) {
        linha.invalidos += 1
        return
      }
      const local = locais.get(i)
      let acao: Acao
      if (!local) acao = 'novo'
      else if (local.deletedAt) acao = 'excluido-aqui'
      else acao = canonico(extrairDados(local)) === canonico(dados.data) ? 'igual' : 'diferente'
      if (acao === 'novo') linha.novos += 1
      if (acao === 'igual') linha.iguais += 1
      if (acao === 'diferente') linha.diferentes += 1
      if (acao === 'excluido-aqui') linha.excluidosAqui += 1
      itens.push({ entidade: nome, id: cab.data.id, createdAt: cab.data.createdAt, updatedAt: cab.data.updatedAt, dados: dados.data as Record<string, unknown>, acao })
    })
    porEntidade.push(linha)
  }

  const soma = (k: 'novos' | 'iguais' | 'diferentes' | 'excluidosAqui' | 'invalidos') => porEntidade.reduce((a, l) => a + l[k], 0)
  return {
    itens,
    porEntidade,
    ignoradas,
    totais: { novos: soma('novos'), iguais: soma('iguais'), diferentes: soma('diferentes'), excluidosAqui: soma('excluidosAqui'), invalidos: soma('invalidos') },
  }
}

export interface ResultadoRestauracao {
  adicionados: number
  substituidos: number
  deixadosDeFora: number
}

/**
 * Grava a restauração numa única transação (tudo ou nada).
 * Registros novos são sempre adicionados. Os que já existem e diferem (ou foram excluídos aqui)
 * só são substituídos se `substituir` for verdadeiro.
 */
export async function aplicarBackup(db: StudyFlowDB, analise: Analise, opcoes: { substituir: boolean }): Promise<ResultadoRestauracao> {
  const r: ResultadoRestauracao = { adicionados: 0, substituidos: 0, deixadosDeFora: 0 }
  await db.transaction('rw', db.tables, async () => {
    for (const item of analise.itens) {
      if (item.acao === 'igual') continue
      if (item.acao === 'novo') {
        await restaurarNaTransacao(db, item.entidade, item)
        r.adicionados += 1
      } else if (opcoes.substituir) {
        const existente = await tabelaDe(db, item.entidade).get(item.id)
        await restaurarNaTransacao(db, item.entidade, item, existente)
        r.substituidos += 1
      } else {
        r.deixadosDeFora += 1
      }
    }
  })
  return r
}

// ---------------------------------------------------------------- CSV

export function celula(v: unknown): string {
  if (v === null || v === undefined) return ''
  const texto = Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' | ') : typeof v === 'object' ? JSON.stringify(v) : String(v)
  // Evita que o Excel trate texto como fórmula.
  const seguro = /^[=+\-@]/.test(texto) && Number.isNaN(Number(texto)) ? `'${texto}` : texto
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

/** CSV de uma entidade, separado por ponto e vírgula e com BOM (abre direto no Excel em português). */
export async function csvDaEntidade(db: StudyFlowDB, nome: NomeEntidade): Promise<{ csv: string; linhas: number }> {
  const registros = (await tabelaDe(db, nome).filter((r) => !r.deletedAt).toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const linhas = registros.map((r) => ({ id: r.id, ...extrairDados(r), criadoEm: r.createdAt, atualizadoEm: r.updatedAt }) as Record<string, unknown>)
  const colunas: string[] = []
  for (const l of linhas) for (const k of Object.keys(l)) if (!colunas.includes(k)) colunas.push(k)
  const corpo = [colunas.map(celula).join(';'), ...linhas.map((l) => colunas.map((c) => celula(l[c])).join(';'))].join('\r\n')
  return { csv: `﻿${corpo}`, linhas: linhas.length }
}


/** Monta um CSV (`;`, BOM, proteção contra fórmulas) a partir de colunas e linhas já calculadas. */
export function montarCsv(colunas: string[], linhas: unknown[][]): string {
  return `\uFEFF${[colunas, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}`
}
