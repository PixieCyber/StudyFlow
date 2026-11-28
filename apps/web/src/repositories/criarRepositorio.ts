import type { DadosEntidade, EntradaEntidade, NomeEntidade } from '@studyflow/shared'
import type { StudyFlowDB } from '@/database/db'
import {
  atualizarNaTransacao,
  criarNaTransacao,
  removerNaTransacao,
  tabelaDe,
} from '@/database/operacoes'
import type { RegistroGenerico, RegistroLocal } from '@/database/types'
import { normalizarTexto } from '@/utils/texto'

export interface Repositorio<N extends NomeEntidade> {
  criar(entrada: EntradaEntidade<N>, opcoes?: { id?: string }): Promise<RegistroLocal<N>>
  obter(id: string): Promise<RegistroLocal<N> | undefined>
  listar(filtro?: (registro: RegistroLocal<N>) => boolean): Promise<RegistroLocal<N>[]>
  /** Busca por um campo indexado (ex.: `concursoId`). Ignora registros excluídos. */
  listarPor(campoIndexado: string, valor: string | number | boolean): Promise<RegistroLocal<N>[]>
  /** Busca por vários valores de um campo indexado (ex.: aulas de várias disciplinas do módulo). */
  listarPorVarios(campoIndexado: string, valores: string[]): Promise<RegistroLocal<N>[]>
  contar(): Promise<number>
  atualizar(id: string, alteracoes: Partial<EntradaEntidade<N>>): Promise<RegistroLocal<N>>
  /** Exclui só este registro (tombstone). Para excluir com filhos, use `removerComFilhos`. */
  remover(id: string): Promise<void>
  /** Busca sem acento e sem diferenciar maiúsculas nos campos de texto informados. */
  buscar(texto: string, campos: Array<keyof DadosEntidade<N> & string>): Promise<RegistroLocal<N>[]>
}

/**
 * Repositório genérico: é a única porta de acesso aos dados locais.
 * Toda escrita grava o registro e a entrada da fila de sincronização na mesma transação.
 */
export function criarRepositorio<N extends NomeEntidade>(db: StudyFlowDB, nome: N): Repositorio<N> {
  const visivel = (r: RegistroGenerico) => !r.deletedAt
  const como = (r: RegistroGenerico) => r as unknown as RegistroLocal<N>
  const escopo = () => [tabelaDe(db, nome), db.outbox, db.metadados]

  return {
    async criar(entrada, opcoes) {
      return como(await db.transaction('rw', escopo(), () => criarNaTransacao(db, nome, entrada, opcoes?.id)))
    },

    async obter(id) {
      const r = await tabelaDe(db, nome).get(id)
      return r && visivel(r) ? como(r) : undefined
    },

    async listar(filtro) {
      const todos = await tabelaDe(db, nome).filter(visivel).toArray()
      const lista = todos.map(como)
      return filtro ? lista.filter(filtro) : lista
    },

    async listarPor(campoIndexado, valor) {
      const lista = await tabelaDe(db, nome)
        .where(campoIndexado)
        .equals(valor as string | number)
        .filter(visivel)
        .toArray()
      return lista.map(como)
    },

    async listarPorVarios(campoIndexado, valores) {
      if (!valores.length) return []
      const lista = await tabelaDe(db, nome).where(campoIndexado).anyOf(valores).filter(visivel).toArray()
      return lista.map(como)
    },

    async contar() {
      return tabelaDe(db, nome).filter(visivel).count()
    },

    async atualizar(id, alteracoes) {
      return como(
        await db.transaction('rw', escopo(), () =>
          atualizarNaTransacao(db, nome, id, alteracoes as Record<string, unknown>),
        ),
      )
    },

    async remover(id) {
      await db.transaction('rw', escopo(), () => removerNaTransacao(db, nome, id))
    },

    async buscar(texto, campos) {
      const termo = normalizarTexto(texto)
      if (!termo) return this.listar()
      return this.listar((r) =>
        campos.some((campo) => {
          const valor = (r as Record<string, unknown>)[campo]
          return typeof valor === 'string' && normalizarTexto(valor).includes(termo)
        }),
      )
    },
  }
}
