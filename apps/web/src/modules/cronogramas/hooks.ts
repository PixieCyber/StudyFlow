import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'
import { progressoAulas, type ProgressoAulas } from '@/services/progressoCronograma'

const porOrdem = <T extends { ordem: number }>(a: T, b: T) => a.ordem - b.ordem

export function useCronogramas(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return []
    const lista = await repositorios.cronograma.listarPor('concursoId', concursoId)
    return lista.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }, [concursoId])
}

export function useCronograma(id: string | undefined) {
  return useLiveQuery(async () => ({ registro: id ? await repositorios.cronograma.obter(id) : undefined }), [id])
}

/** Módulos, disciplinas dos módulos e aulas de um cronograma, já ordenados. */
export function useEstruturaCronograma(cronogramaId: string | undefined) {
  return useLiveQuery(async () => {
    if (!cronogramaId) return { modulos: [], mds: [], aulas: [] }
    const modulos = (await repositorios.modulo.listarPor('cronogramaId', cronogramaId)).sort(porOrdem)
    const mds = (await repositorios.moduloDisciplina.listarPorVarios('moduloId', modulos.map((m) => m.id))).sort(porOrdem)
    const aulas = (await repositorios.aula.listarPorVarios('moduloDisciplinaId', mds.map((m) => m.id))).sort(porOrdem)
    return { modulos, mds, aulas }
  }, [cronogramaId])
}

export type EstruturaCronograma = NonNullable<ReturnType<typeof useEstruturaCronograma>>

/** Progresso de cada cronograma do concurso (para a aba Cronogramas). */
export function useResumoCronogramas(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    const resumo = new Map<string, ProgressoAulas & { modulos: number }>()
    if (!concursoId) return resumo
    const [modulos, mds, aulas] = await Promise.all([
      repositorios.modulo.listarPor('concursoId', concursoId),
      repositorios.moduloDisciplina.listarPor('concursoId', concursoId),
      repositorios.aula.listarPor('concursoId', concursoId),
    ])
    const cronDoModulo = new Map(modulos.map((m) => [m.id, m.cronogramaId]))
    const cronDaMd = new Map(mds.map((md) => [md.id, cronDoModulo.get(md.moduloId)]))
    const crons = new Set(modulos.map((m) => m.cronogramaId))
    for (const c of crons) {
      const doCron = aulas.filter((a) => cronDaMd.get(a.moduloDisciplinaId) === c)
      resumo.set(c, { ...progressoAulas(doCron), modulos: modulos.filter((m) => m.cronogramaId === c).length })
    }
    return resumo
  }, [concursoId])
}
