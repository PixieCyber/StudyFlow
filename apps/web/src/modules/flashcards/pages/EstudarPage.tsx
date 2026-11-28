import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { db } from '@/database'
import { repositorios } from '@/repositories'
import { estaPendente, registrarRevisao } from '@/services/sm2'
import { SessaoCartoes, type ItemSessao } from '../SessaoCartoes'

/** Estudo de flashcards: novos + vencidos (ou todos, no treino livre). */
export function EstudarPage() {
  const [params] = useSearchParams()
  const baralhoId = params.get('baralho') ?? ''
  const livre = params.get('modo') === 'livre'
  const [dados, setDados] = useState<{ itens: ItemSessao[]; nome: string } | null>(null)
  useEffect(() => {
    let ativo = true
    setDados(null)
    void (async () => {
      const [todos, baralho] = await Promise.all([
        baralhoId ? repositorios.flashcard.listarPor('baralhoId', baralhoId) : repositorios.flashcard.listar(),
        baralhoId ? repositorios.baralho.obter(baralhoId) : Promise.resolve(undefined),
      ])
      if (!ativo) return
      const agora = new Date()
      const elegiveis = livre ? todos : todos.filter((c) => estaPendente(c.proximaRevisao, agora))
      setDados({
        nome: baralho?.nome ?? 'Todos os baralhos',
        itens: elegiveis.map((c) => ({ id: c.id, frente: c.frente, verso: c.verso, explicacao: c.explicacao, favorito: c.favorito, estado: c })),
      })
    })()
    return () => { ativo = false }
  }, [baralhoId, livre])

  if (!dados) return null
  return (
    <SessaoCartoes
      key={`${baralhoId}-${livre}`}
      itens={dados.itens}
      nomeColecao={dados.nome}
      livre={livre}
      voltar={{ para: '/flashcards', rotulo: 'Voltar aos flashcards' }}
      linkTreinoLivre={`/flashcards/estudar?${baralhoId ? `baralho=${baralhoId}&` : ''}modo=livre`}
      textoVazioLivre="Adicione flashcards para poder treinar."
      aoAvaliar={async (item, nota) => { await registrarRevisao(db, item.id, nota) }}
      aoFavoritar={async (item) => (await repositorios.flashcard.atualizar(item.id, { favorito: !item.favorito })).favorito}
    />
  )
}
