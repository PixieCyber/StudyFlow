import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'

export function useCursos() {
  return useLiveQuery(async () => {
    const [cursos, disciplinas, atividades, sessoes] = await Promise.all([
      repositorios.curso.listar(),
      repositorios.disciplinaCurso.listar(),
      repositorios.atividade.listar(),
      repositorios.sessaoEstudo.listar((s) => Boolean(s.cursoId)),
    ])
    return { cursos: cursos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), disciplinas, atividades, sessoes }
  }, [])
}

export function useCurso(id: string | undefined) {
  return useLiveQuery(async () => {
    if (!id) return { registro: undefined }
    const registro = await repositorios.curso.obter(id)
    const [disciplinas, atividades, sessoes] = await Promise.all([
      repositorios.disciplinaCurso.listarPor('cursoId', id),
      repositorios.atividade.listarPor('cursoId', id),
      repositorios.sessaoEstudo.listarPor('cursoId', id),
    ])
    return { registro, disciplinas, atividades, sessoes }
  }, [id])
}

/** `datetime-local` (hora do aparelho) <-> ISO. */
export const paraCampoDataHora = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`
}
export const deCampoDataHora = (valor: string) => (valor ? new Date(valor).toISOString() : undefined)
