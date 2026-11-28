import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'

/** Registros brutos para os relatórios; filtros e contas ficam na página (e em services/). */
export function useDadosRelatorio() {
  return useLiveQuery(async () => {
    const [concursos, disciplinas, topicos, sessoes, questoes, erros, revisoes, cartoes, atividades, cursos, vocabulos, idiomas] = await Promise.all([
      repositorios.concurso.listar(),
      repositorios.disciplina.listar(),
      repositorios.topico.listar(),
      repositorios.sessaoEstudo.listar(),
      repositorios.registroQuestoes.listar(),
      repositorios.erro.listar(),
      repositorios.revisao.listar(),
      repositorios.flashcard.listar(),
      repositorios.atividade.listar(),
      repositorios.curso.listar(),
      repositorios.vocabulo.listar(),
      repositorios.idioma.listar(),
    ])
    return { concursos, disciplinas, topicos, sessoes, questoes, erros, revisoes, cartoes, atividades, cursos, vocabulos, idiomas }
  }, [])
}
