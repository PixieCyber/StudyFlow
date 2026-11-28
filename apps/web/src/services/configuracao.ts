import { ID_CONFIGURACAO, type EntradaEntidade } from '@studyflow/shared'
import type { Repositorio } from '@/repositories'
import type { RegistroLocal } from '@/database/types'

/** Devolve a configuração única, criando-a com os padrões na primeira vez. */
export async function obterConfiguracao(
  repo: Repositorio<'configuracao'>,
): Promise<RegistroLocal<'configuracao'>> {
  const existente = await repo.obter(ID_CONFIGURACAO)
  if (existente) return existente
  try {
    return await repo.criar({}, { id: ID_CONFIGURACAO })
  } catch (erro) {
    // Duas chamadas ao mesmo tempo: a outra venceu, então é só ler o registro criado.
    const criada = await repo.obter(ID_CONFIGURACAO)
    if (criada) return criada
    throw erro
  }
}

/** Lê a configuração sem criar nada (quem ainda não mudou nada usa os padrões). */
export async function lerConfiguracao(repo: Repositorio<'configuracao'>): Promise<RegistroLocal<'configuracao'> | undefined> {
  return repo.obter(ID_CONFIGURACAO)
}

/** Altera a configuração; o registro único só passa a existir quando algo é salvo. */
export async function salvarConfiguracao(
  repo: Repositorio<'configuracao'>,
  alteracoes: Partial<EntradaEntidade<'configuracao'>>,
): Promise<RegistroLocal<'configuracao'>> {
  const atual = await repo.obter(ID_CONFIGURACAO)
  if (!atual) {
    try {
      return await repo.criar({ ...alteracoes }, { id: ID_CONFIGURACAO })
    } catch {
      // Outra chamada criou ao mesmo tempo: aplica por cima do que existe.
    }
  }
  return repo.atualizar(ID_CONFIGURACAO, alteracoes)
}
