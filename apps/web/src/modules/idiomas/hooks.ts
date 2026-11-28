import { useLiveQuery } from 'dexie-react-hooks'
import { repositorios } from '@/repositories'

/** Idiomas com o que a lista precisa (vocabulário e sessões), numa leitura só. */
export function useIdiomas() {
  return useLiveQuery(async () => {
    const [idiomas, vocabulos, sessoes] = await Promise.all([
      repositorios.idioma.listar(),
      repositorios.vocabulo.listar(),
      repositorios.sessaoEstudo.listar((s) => s.categoria === 'idioma'),
    ])
    return { idiomas: idiomas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), vocabulos, sessoes }
  }, [])
}

export function useIdioma(id: string | undefined) {
  return useLiveQuery(async () => {
    if (!id) return { registro: undefined }
    const registro = await repositorios.idioma.obter(id)
    const [vocabulos, notas, sessoes] = await Promise.all([
      repositorios.vocabulo.listarPor('idiomaId', id),
      repositorios.notaIdioma.listarPor('idiomaId', id),
      repositorios.sessaoEstudo.listarPor('idiomaId', id),
    ])
    return { registro, vocabulos, notas, sessoes }
  }, [id])
}
