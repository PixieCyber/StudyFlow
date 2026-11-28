import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'
import { lerConfiguracao } from '@/services/configuracao'
import { resumir } from '@/services/desempenho'
import { pendentesComPrazo, situacaoPrazo } from '@/services/faculdade'
import { diaLocal, inicioDaSemana, segundosEstudados, sequenciaDias } from '@/services/painel'
import { estaPendente } from '@/services/sm2'
import { hojeISO } from '@/utils/datas'

/**
 * Lê os registros reais e devolve os números do painel.
 * Nada é estimado: sem registros, os valores ficam em zero ou nulos e a tela mostra "—".
 */
/** `dia` (yyyy-MM-dd) só serve para recalcular tudo quando a data muda com o aplicativo aberto. */
export function usePainel(dia: string) {
  return useLiveQuery(async () => {
    const hoje = hojeISO()
    const semana = inicioDaSemana(hoje)
    const agora = new Date()
    const [concursos, cartoes, revisoes, erros, questoes, sessoes, aulas, metas, vocabulos, atividades, cursos, config] = await Promise.all([
      repositorios.concurso.listar(),
      repositorios.flashcard.listar(),
      repositorios.revisao.listar(),
      repositorios.erro.listar(),
      repositorios.registroQuestoes.listar(),
      repositorios.sessaoEstudo.listar(),
      repositorios.aula.listar(),
      repositorios.meta.listar(),
      repositorios.vocabulo.listar(),
      repositorios.atividade.listar(),
      repositorios.curso.listar(),
      lerConfiguracao(repositorios.configuracao),
    ])

    const questoesSemana = questoes.filter((q) => q.data >= semana && q.data <= hoje)
    const diasAtivos = [
      ...revisoes.map((r) => diaLocal(r.data)),
      ...questoes.map((q) => q.data),
      ...sessoes.map((s) => diaLocal(s.inicio)),
    ]

    return {
      hoje,
      nome: config?.nomeExibicao ?? null,
      metas: metas.filter((m) => m.concursoId === null).map((m) => ({ tipo: m.tipo, valor: m.valor })),
      temAlgumDado: concursos.length + cartoes.length + questoes.length + sessoes.length + vocabulos.length + atividades.length > 0,
      concursos,
      cartoes: { total: cartoes.length, pendentes: cartoes.filter((c) => estaPendente(c.proximaRevisao, agora)).length },
      revisoesHoje: revisoes.filter((r) => diaLocal(r.data) === hoje).length,
      errosPendentes: erros.filter((e) => e.situacaoRevisao === 'pendente').length,
      totalErros: erros.length,
      questoesHoje: resumir(questoes.filter((q) => q.data === hoje)),
      questoesSemana: resumir(questoesSemana),
      questoesTotal: resumir(questoes),
      sessoes: { quantidade: sessoes.length, ...segundosEstudados(sessoes, hoje) },
      sequencia: sequenciaDias(diasAtivos, hoje),
      vocabulosPendentes: vocabulos.filter((v) => estaPendente(v.proximaRevisao, agora)).length,
      prazosAtividades: pendentesComPrazo(atividades)
        .map((a) => ({ a, situacao: situacaoPrazo(a.prazo!, hoje), curso: cursos.find((c) => c.id === a.cursoId)?.nome ?? 'Curso' }))
        .filter((x) => x.situacao !== 'futuro')
        .slice(0, 5),
      aulasHoje: aulas.filter((a) => a.dataPrevista === hoje && a.status !== 'concluida'),
    }
  }, [dia])
}

export type Painel = NonNullable<ReturnType<typeof usePainel>>
