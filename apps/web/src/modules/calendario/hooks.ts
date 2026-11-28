import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'
import { itensDoPeriodo } from '@/services/calendario'

/** Itens de [de, ate] vindos de todas as fontes, mais os eventos próprios (para editar). */
export function useAgenda(de: string, ate: string) {
  return useLiveQuery(async () => {
    const [aulas, concursos, atividades, cursos, disciplinasCurso, sessoes, eventos] = await Promise.all([
      repositorios.aula.listar(),
      repositorios.concurso.listar(),
      repositorios.atividade.listar(),
      repositorios.curso.listar(),
      repositorios.disciplinaCurso.listar(),
      repositorios.sessaoEstudo.listar(),
      repositorios.evento.listar(),
    ])
    return { itens: itensDoPeriodo({ aulas, concursos, atividades, cursos, disciplinasCurso, sessoes, eventos }, de, ate), eventos }
  }, [de, ate])
}
