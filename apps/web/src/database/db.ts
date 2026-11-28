import Dexie, { type Table } from 'dexie'
import { nomesEntidades, type NomeEntidade } from '@studyflow/shared'
import type { Conflito, EntradaOutbox, ItemMeta } from './types'

/**
 * Índices por tabela (a chave primária é sempre `id`).
 * `syncState` é indexado em todas para localizar pendências e erros rapidamente.
 * Campos com valor nulo (como `deletedAt`) não podem ser indexados; a exclusão lógica é filtrada em memória.
 */
const indices: Record<NomeEntidade, string> = {
  concurso: 'arquivado, situacao, updatedAt',
  edital: 'concursoId, [concursoId+ordem]',
  disciplina: 'editalId, concursoId, [editalId+ordem]',
  topico: 'disciplinaId, editalId, concursoId, parentId, status, [disciplinaId+ordem]',
  cronograma: 'concursoId',
  modulo: 'cronogramaId, concursoId, [cronogramaId+ordem]',
  moduloDisciplina: 'moduloId, concursoId, [moduloId+ordem]',
  aula: 'moduloDisciplinaId, concursoId, dataPrevista, status',
  erro: 'concursoId, disciplinaId, topicoId, banca, motivo, situacaoRevisao, data',
  registroQuestoes: 'concursoId, disciplinaId, topicoId, banca, data',
  baralho: 'concursoId, cursoId, idiomaId',
  flashcard: 'baralhoId, concursoId, disciplinaId, topicoId, proximaRevisao, favorito',
  revisao: 'flashcardId, data',
  idioma: 'nome',
  vocabulo: 'idiomaId, proximaRevisao',
  notaIdioma: 'idiomaId',
  curso: 'tipo',
  disciplinaCurso: 'cursoId, semestre',
  atividade: 'cursoId, disciplinaCursoId, prazo, tipo',
  evento: 'inicio, categoria',
  sessaoEstudo: 'inicio, concursoId, disciplinaId, cursoId, idiomaId',
  meta: 'tipo',
  configuracao: '',
}

/** Estrutura da versão 1 (congelada: nunca editar, só acrescentar versões). Tinha um erro: a tabela interna `meta` escondia a entidade `meta`. */
export function storesV1(): Record<string, string> {
  const stores: Record<string, string> = {}
  for (const nome of nomesEntidades) {
    const extra = indices[nome]
    stores[nome] = ['id', extra, 'syncState'].filter(Boolean).join(', ')
  }
  stores.outbox = 'opId, [entity+recordId], nextAttemptAt, createdAt'
  stores.conflicts = 'id, entity'
  stores.meta = 'chave'
  return stores
}

export class StudyFlowDB extends Dexie {
  outbox!: Table<EntradaOutbox, string>
  conflicts!: Table<Conflito, string>
  /** Dados internos (ex.: identificador deste aparelho). Não confundir com a entidade `meta` (metas de estudo). */
  metadados!: Table<ItemMeta, string>

  constructor(nome = 'studyflow', opcoes?: ConstructorParameters<typeof Dexie>[1]) {
    super(nome, opcoes)
    this.version(1).stores(storesV1())
    // v2: a tabela interna sai de `meta` para `metadados` (copiando o que havia, como o deviceId).
    this.version(2)
      .stores({ metadados: 'chave' })
      .upgrade(async (tx) => {
        const antigos = await tx.table('meta').toArray()
        if (antigos.length) await tx.table('metadados').bulkPut(antigos)
      })
    // v3: remove a tabela `meta` antiga (chave `chave`)...
    this.version(3).stores({ meta: null })
    // v4: ...e cria a de verdade, a das metas de estudo.
    this.version(4).stores({ meta: ['id', indices.meta, 'syncState'].filter(Boolean).join(', ') })
  }
}
