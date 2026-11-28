import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'
import { progressoConcurso, progressoPorEdital, VAZIO, type ProgressoConcurso } from '@/services/progresso'

const porOrdem = <T extends { ordem: number }>(a: T, b: T) => a.ordem - b.ordem

/**
 * Os hooks devolvem `undefined` enquanto carregam. Para itens únicos, `{ registro: undefined }`
 * significa "não existe" (diferente de "ainda carregando").
 */
export function useConcursos() {
  return useLiveQuery(() => repositorios.concurso.listar(), [])
}

export function useConcurso(id: string | undefined) {
  return useLiveQuery(async () => ({ registro: id ? await repositorios.concurso.obter(id) : undefined }), [id])
}

export function useEdital(id: string | undefined) {
  return useLiveQuery(async () => ({ registro: id ? await repositorios.edital.obter(id) : undefined }), [id])
}

export function useEditaisDoConcurso(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return []
    return (await repositorios.edital.listarPor('concursoId', concursoId)).sort(porOrdem)
  }, [concursoId])
}

/** Disciplinas e tópicos de um edital, já ordenados. */
export function useArvoreEdital(editalId: string | undefined) {
  return useLiveQuery(async () => {
    if (!editalId) return { disciplinas: [], topicos: [] }
    const [disciplinas, topicos] = await Promise.all([
      repositorios.disciplina.listarPor('editalId', editalId),
      repositorios.topico.listarPor('editalId', editalId),
    ])
    return { disciplinas: disciplinas.sort(porOrdem), topicos: topicos.sort(porOrdem) }
  }, [editalId])
}

export interface ResumoConcurso extends ProgressoConcurso {
  editais: number
}

/** Progresso geral de todos os concursos (para a listagem). */
export function useResumoConcursos() {
  return useLiveQuery(async () => {
    const [editais, topicos] = await Promise.all([repositorios.edital.listar(), repositorios.topico.listar()])
    const porEdital = progressoPorEdital(topicos)
    const resumo = new Map<string, ResumoConcurso>()
    const agrupados = new Map<string, string[]>()
    for (const e of editais) agrupados.set(e.concursoId, [...(agrupados.get(e.concursoId) ?? []), e.id])
    for (const [concursoId, ids] of agrupados) {
      const p = progressoConcurso(ids.map((id) => porEdital.get(id) ?? VAZIO))
      resumo.set(concursoId, { ...p, editais: ids.length })
    }
    return resumo
  }, [])
}

/** Progresso de cada edital de um concurso. */
export function useProgressoEditais(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return new Map()
    return progressoPorEdital(await repositorios.topico.listarPor('concursoId', concursoId))
  }, [concursoId])
}

/** Editais, disciplinas e assuntos de um concurso, para os seletores de erros, questões e cronogramas. */
export function useOpcoesConcurso(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return { editais: [], disciplinas: [], topicos: [], nomeDisciplina: new Map<string, string>(), nomeTopico: new Map<string, string>() }
    const [editais, disciplinas, topicos] = await Promise.all([
      repositorios.edital.listarPor('concursoId', concursoId),
      repositorios.disciplina.listarPor('concursoId', concursoId),
      repositorios.topico.listarPor('concursoId', concursoId),
    ])
    return {
      editais: editais.sort(porOrdem),
      disciplinas: disciplinas.sort(porOrdem),
      topicos: topicos.sort(porOrdem),
      nomeDisciplina: new Map(disciplinas.map((d) => [d.id, d.nome])),
      nomeTopico: new Map(topicos.map((t) => [t.id, t.nome])),
    }
  }, [concursoId])
}

export type OpcoesConcurso = NonNullable<ReturnType<typeof useOpcoesConcurso>>
