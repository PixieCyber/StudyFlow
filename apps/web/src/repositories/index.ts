import { nomesEntidades, type NomeEntidade } from '@studyflow/shared'
import { db as bancoPadrao } from '@/database'
import type { StudyFlowDB } from '@/database/db'
import { criarRepositorio, type Repositorio } from './criarRepositorio'
import { removerComFilhos } from './removerComFilhos'

export type Repositorios = { [N in NomeEntidade]: Repositorio<N> }

export function criarRepositorios(db: StudyFlowDB): Repositorios {
  const mapa = {} as Record<string, unknown>
  for (const nome of nomesEntidades) mapa[nome] = criarRepositorio(db, nome)
  return mapa as Repositorios
}

/** Repositórios do banco real do aplicativo. */
export const repositorios = criarRepositorios(bancoPadrao)

export const removerArvore = (entidade: NomeEntidade, id: string) =>
  removerComFilhos(bancoPadrao, entidade, id)

export { criarRepositorio, removerComFilhos }
export type { Repositorio }
