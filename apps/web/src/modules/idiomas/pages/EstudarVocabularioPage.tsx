import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { db } from '@/database'
import { SessaoCartoes, type ItemSessao } from '@/modules/flashcards/SessaoCartoes'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { repositorios } from '@/repositories'
import { ehMandarim, registrarRevisaoVocabulo } from '@/services/idiomas'
import { estaPendente } from '@/services/sm2'
import { BotaoOuvir } from '../Pronuncia'

/** Estudo de vocabulário com SM-2. `?sentido=inverso` mostra a tradução e pede a palavra. */
export function EstudarVocabularioPage() {
  const { idiomaId } = useParams()
  const [params] = useSearchParams()
  const livre = params.get('modo') === 'livre'
  const inverso = params.get('sentido') === 'inverso'
  const [dados, setDados] = useState<{ itens: ItemSessao[]; nome: string; codigo: string; textos: Map<string, string> } | null | undefined>(undefined)
  useEffect(() => {
    if (!idiomaId) return
    let ativo = true
    setDados(undefined)
    void (async () => {
      const idioma = await repositorios.idioma.obter(idiomaId)
      if (!ativo) return
      if (!idioma) return setDados(null)
      const mandarim = ehMandarim(idioma.codigo)
      const todos = await repositorios.vocabulo.listarPor('idiomaId', idiomaId)
      if (!ativo) return
      const agora = new Date()
      const textos = new Map<string, string>()
      const itens: ItemSessao[] = todos
        .filter((v) => livre || estaPendente(v.proximaRevisao, agora))
        .map((v) => {
          textos.set(v.id, v.hanzi || v.palavra)
          const lado = (
            <>
              {mandarim && v.hanzi && <span lang="zh" className="block text-4xl">{v.hanzi}</span>}
              <span className="block">{v.palavra}</span>
              {mandarim && v.pinyin && <span className="block text-base text-cinza-500">{v.pinyin}{v.tom !== undefined ? ` (tom ${v.tom})` : ''}</span>}
              {v.pronuncia && <span className="block text-base text-cinza-500">/{v.pronuncia}/</span>}
            </>
          )
          return {
            id: v.id,
            frente: inverso ? v.traducao : mandarim && v.hanzi ? <span lang="zh" className="block text-4xl">{v.hanzi}</span> : v.palavra,
            verso: inverso ? lado : (<><span className="block">{v.traducao}</span>{mandarim && v.pinyin && <span className="block text-base text-cinza-500">{v.pinyin}</span>}{mandarim && v.hanzi && <span className="block text-base text-cinza-500">{v.palavra}</span>}</>),
            explicacao: v.exemplo,
            estado: v,
          }
        })
      setDados({ itens, nome: idioma.nome, codigo: idioma.codigo, textos })
    })()
    return () => { ativo = false }
  }, [idiomaId, livre, inverso])

  if (dados === undefined) return null
  if (dados === null) return <NotFoundPage />
  const base = `/idiomas/${idiomaId}`
  const sentido = inverso ? '&sentido=inverso' : ''
  return (
    <SessaoCartoes
      key={`${livre}-${inverso}`}
      itens={dados.itens}
      nomeColecao={`${dados.nome}${inverso ? ' · tradução → palavra' : ''}`}
      livre={livre}
      voltar={{ para: base, rotulo: `Voltar para ${dados.nome}` }}
      linkTreinoLivre={`${base}/estudar?modo=livre${sentido}`}
      textoVazioLivre="Cadastre palavras para poder treinar."
      aoAvaliar={async (item, nota) => { await registrarRevisaoVocabulo(db, item.id, nota) }}
      acaoExtra={(item) => <BotaoOuvir texto={dados.textos.get(item.id) ?? ''} codigo={dados.codigo} />}
    />
  )
}
