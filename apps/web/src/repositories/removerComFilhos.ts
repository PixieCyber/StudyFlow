import type { NomeEntidade } from '@studyflow/shared'
import type { StudyFlowDB } from '@/database/db'
import { removerNaTransacao, tabelaDe } from '@/database/operacoes'
import { filhos } from '@/database/relacoes'

/** Exclui o registro e toda a sua árvore de filhos em uma única transação (tudo ou nada). */
export async function removerComFilhos(db: StudyFlowDB, entidade: NomeEntidade, id: string): Promise<number> {
  return db.transaction('rw', db.tables, async () => {
    const coletados: Array<{ entidade: NomeEntidade; id: string }> = []
    const visitados = new Set<string>()

    const coletar = async (nome: NomeEntidade, registroId: string) => {
      const chave = `${nome}:${registroId}`
      if (visitados.has(chave)) return
      visitados.add(chave)
      coletados.push({ entidade: nome, id: registroId })
      for (const { entidade: filha, campo } of filhos[nome] ?? []) {
        const registros = await tabelaDe(db, filha)
          .where(campo)
          .equals(registroId)
          .filter((r) => !r.deletedAt)
          .toArray()
        for (const r of registros) await coletar(filha, r.id)
      }
    }

    await coletar(entidade, id)
    // Filhos primeiro, pai por último
    for (const item of coletados.reverse()) await removerNaTransacao(db, item.entidade, item.id)
    return coletados.length
  })
}
