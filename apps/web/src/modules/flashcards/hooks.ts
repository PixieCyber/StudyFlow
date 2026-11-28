import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'

/** Tudo o que as telas de flashcards precisam, numa leitura só (atualiza sozinha quando algo muda). */
export function useDadosFlashcards() {
  return useLiveQuery(async () => {
    const [baralhos, cartoes, concursos, disciplinas, topicos, cursos, idiomas] = await Promise.all([
      repositorios.baralho.listar(),
      repositorios.flashcard.listar(),
      repositorios.concurso.listar(),
      repositorios.disciplina.listar(),
      repositorios.topico.listar(),
      repositorios.curso.listar(),
      repositorios.idioma.listar(),
    ])
    return {
      baralhos: baralhos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      cartoes,
      concursos,
      cursos,
      idiomas,
      nomeBaralho: new Map(baralhos.map((b) => [b.id, b.nome])),
      nomeConcurso: new Map(concursos.map((c) => [c.id, c.nome])),
      nomeDisciplina: new Map(disciplinas.map((d) => [d.id, d.nome])),
      nomeTopico: new Map(topicos.map((t) => [t.id, t.nome])),
    }
  }, [])
}

export type DadosFlashcards = NonNullable<ReturnType<typeof useDadosFlashcards>>
