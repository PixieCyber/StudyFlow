import { repositorios } from '@/repositories'
import { lerConfiguracao } from '@/services/configuracao'
import { CONFIG_PADRAO, type ConfigPomodoro, type SessaoParaGravar } from '@/services/pomodoro'

/** Carregado sob demanda (traz o banco de dados): só entra em cena quando uma fase termina. */
export async function configPomodoro(): Promise<{ pomodoro: ConfigPomodoro; notificar: boolean }> {
  const cfg = await lerConfiguracao(repositorios.configuracao)
  return { pomodoro: cfg?.pomodoro ?? CONFIG_PADRAO, notificar: cfg?.notificacoesLocais ?? true }
}

export async function gravarSessao(s: SessaoParaGravar): Promise<void> {
  const v = s.vinculo
  await repositorios.sessaoEstudo.criar({
    inicio: s.inicio,
    fim: s.fim,
    duracaoSegundos: s.duracaoSegundos,
    pausas: s.pausas,
    ciclosPomodoro: s.ciclosPomodoro,
    categoria: v.categoria,
    concursoId: v.categoria === 'concurso' ? v.concursoId : null,
    editalId: v.categoria === 'concurso' ? v.editalId : null,
    disciplinaId: v.categoria === 'concurso' ? v.disciplinaId : null,
    topicoId: v.categoria === 'concurso' ? v.topicoId : null,
    cursoId: v.categoria === 'faculdade' || v.categoria === 'curso' ? v.cursoId : null,
    idiomaId: v.categoria === 'idioma' ? v.idiomaId : null,
  })
}
