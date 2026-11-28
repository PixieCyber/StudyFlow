import type { NomeEntidade } from '@studyflow/shared'

/**
 * Quem é filho de quem. Ao excluir um registro, os filhos recebem tombstone na mesma transação.
 * Histórico (sessões de estudo, revisões feitas e registros de questões) não é filho de edital/aula,
 * então não some junto com eles; revisões só saem junto com o próprio flashcard.
 */
export const filhos: Partial<Record<NomeEntidade, Array<{ entidade: NomeEntidade; campo: string }>>> = {
  concurso: [
    { entidade: 'edital', campo: 'concursoId' },
    { entidade: 'cronograma', campo: 'concursoId' },
    { entidade: 'erro', campo: 'concursoId' },
    { entidade: 'registroQuestoes', campo: 'concursoId' },
    { entidade: 'baralho', campo: 'concursoId' },
  ],
  edital: [{ entidade: 'disciplina', campo: 'editalId' }],
  disciplina: [{ entidade: 'topico', campo: 'disciplinaId' }],
  topico: [{ entidade: 'topico', campo: 'parentId' }],
  cronograma: [{ entidade: 'modulo', campo: 'cronogramaId' }],
  modulo: [{ entidade: 'moduloDisciplina', campo: 'moduloId' }],
  moduloDisciplina: [{ entidade: 'aula', campo: 'moduloDisciplinaId' }],
  baralho: [{ entidade: 'flashcard', campo: 'baralhoId' }],
  flashcard: [{ entidade: 'revisao', campo: 'flashcardId' }],
  idioma: [
    { entidade: 'vocabulo', campo: 'idiomaId' },
    { entidade: 'notaIdioma', campo: 'idiomaId' },
    { entidade: 'baralho', campo: 'idiomaId' },
  ],
  curso: [
    { entidade: 'disciplinaCurso', campo: 'cursoId' },
    { entidade: 'baralho', campo: 'cursoId' },
  ],
  disciplinaCurso: [{ entidade: 'atividade', campo: 'disciplinaCursoId' }],
}
