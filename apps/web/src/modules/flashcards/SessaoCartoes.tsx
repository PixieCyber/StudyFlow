import { ArrowLeft, Check, Eye, PartyPopper, Shuffle, Star } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { notas, previsaoIntervalos, rotuloIntervalo, rotuloNota, type EstadoRepeticao, type NotaRevisao } from '@/services/sm2'
import { cn } from '@/utils/cn'

export interface ItemSessao {
  id: string
  frente: ReactNode
  verso: ReactNode
  explicacao?: string
  estado: EstadoRepeticao
  favorito?: boolean
}

const estiloNota: Record<NotaRevisao, string> = {
  errei: 'bg-rosa-100 text-roxo-900 hover:bg-rosa-200',
  dificil: 'bg-lilas-100 text-roxo-900 hover:bg-lilas-200',
  bom: 'bg-roxo-600 text-white hover:bg-roxo-700',
  facil: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
}

export function embaralhar<T>(lista: T[]): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

interface Props {
  itens: ItemSessao[]
  nomeColecao: string
  livre: boolean
  voltar: { para: string; rotulo: string }
  /** Para onde vai o botão "Treino livre" quando não há nada pendente (omitido = sem botão). */
  linkTreinoLivre?: string
  textoVazioLivre: string
  /** Grava a nota (não é chamado no treino livre). */
  aoAvaliar: (item: ItemSessao, nota: NotaRevisao) => Promise<void>
  aoFavoritar?: (item: ItemSessao) => Promise<boolean>
  acaoExtra?: (item: ItemSessao) => ReactNode
}

/**
 * Sessão de estudo por cartões (flashcards e vocabulário). A fila é fixada ao abrir.
 * Cartão em que se errou volta ao fim da fila. No treino livre nada é gravado.
 */
export function SessaoCartoes({ itens, nomeColecao, livre, voltar, linkTreinoLivre, textoVazioLivre, aoAvaliar, aoFavoritar, acaoExtra }: Props) {
  const [fila, setFila] = useState<ItemSessao[]>(() => embaralhar(itens))
  const [indice, setIndice] = useState(0)
  const [revelado, setRevelado] = useState(false)
  const [contagem, setContagem] = useState<Record<NotaRevisao, number>>({ errei: 0, dificil: 0, bom: 0, facil: 0 })
  const [falha, setFalha] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const atual = fila[indice]
  const total = fila.length

  const avaliar = async (nota: NotaRevisao) => {
    if (!atual || ocupado) return
    setOcupado(true)
    setFalha(null)
    try {
      if (!livre) await aoAvaliar(atual, nota)
      setContagem((c) => ({ ...c, [nota]: c[nota] + 1 }))
      if (nota === 'errei') setFila((f) => [...f, f[indice]])
      setIndice((i) => i + 1)
      setRevelado(false)
    } catch {
      setFalha('Não foi possível salvar esta resposta. Tente de novo.')
    } finally {
      setOcupado(false)
    }
  }

  const reembaralhar = () => setFila((f) => [...f.slice(0, indice + 1), ...embaralhar(f.slice(indice + 1))])

  const favoritar = async () => {
    if (!atual || !aoFavoritar) return
    const novo = await aoFavoritar(atual)
    setFila((f) => f.map((c) => (c.id === atual.id ? { ...c, favorito: novo } : c)))
  }

  // Atalhos: Espaço/Enter mostra a resposta; 1 a 4 avaliam.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (alvo.closest('input, textarea, select, dialog')) return
      if (!revelado && (e.key === ' ' || e.key === 'Enter') && !alvo.closest('button, a')) {
        e.preventDefault()
        setRevelado(true)
      } else if (revelado && ['1', '2', '3', '4'].includes(e.key)) {
        void avaliar(notas[Number(e.key) - 1])
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  })

  const linkVoltar = (
    <Link to={voltar.para} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-roxo-600">
      <ArrowLeft size={16} aria-hidden /> {voltar.rotulo}
    </Link>
  )

  if (total === 0) {
    return (
      <div className="animate-entrada">
        {linkVoltar}
        <EmptyState
          icone={PartyPopper}
          titulo={livre ? 'Nada para treinar aqui' : 'Nada para estudar agora'}
          texto={livre ? textoVazioLivre : 'Tudo está em dia. Volte amanhã ou faça um treino livre, que não altera o agendamento.'}
          acao={!livre && linkTreinoLivre ? <Link to={linkTreinoLivre} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-lilas-100 px-4 text-sm font-medium text-roxo-700 hover:bg-lilas-200"><Shuffle size={16} aria-hidden /> Treino livre</Link> : undefined}
        />
      </div>
    )
  }

  if (!atual) {
    const respostas = Object.values(contagem).reduce((a, b) => a + b, 0)
    return (
      <div className="animate-entrada">
        {linkVoltar}
        <Card className="mx-auto max-w-lg text-center">
          <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-lilas-100 text-roxo-600"><PartyPopper size={26} aria-hidden /></span>
          <h1 className="text-xl font-semibold text-roxo-900">Sessão concluída</h1>
          <p className="mt-1 text-sm text-cinza-600">
            {respostas} {respostas === 1 ? 'resposta' : 'respostas'} em {nomeColecao}.
            {livre ? ' Treino livre: o agendamento não foi alterado.' : ''}
          </p>
          <dl className="mt-5 grid grid-cols-4 gap-2">
            {notas.map((n) => (
              <div key={n} className="rounded-xl bg-lilas-50 p-2">
                <dt className="text-xs text-cinza-500">{rotuloNota[n]}</dt>
                <dd className="text-xl font-semibold text-roxo-900">{contagem[n]}</dd>
              </div>
            ))}
          </dl>
          <Link to={voltar.para} className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-roxo-600 px-5 text-sm font-medium text-white shadow-suave hover:bg-roxo-700">Concluir</Link>
        </Card>
      </div>
    )
  }

  const previsao = previsaoIntervalos(atual.estado)
  return (
    <div className="animate-entrada mx-auto max-w-2xl">
      {linkVoltar}
      <div className="mb-3 flex items-center justify-between gap-3 text-sm text-cinza-600">
        <span className="truncate">{nomeColecao}{livre && ' · treino livre'}</span>
        <span aria-live="polite">Cartão {Math.min(indice + 1, total)} de {total}</span>
      </div>
      {total - indice > 2 && (
        <button type="button" onClick={reembaralhar} className="-mt-2 mb-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-roxo-600">
          <Shuffle size={14} aria-hidden /> Embaralhar os próximos
        </button>
      )}
      <Progress valor={(indice / total) * 100} rotulo="Progresso da sessão" className="mb-4" />

      <Card className="min-h-56">
        <div className="mb-2 flex items-start justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-cinza-500">{revelado ? 'Resposta' : 'Pergunta'}</p>
          <div className="-mr-2 -mt-2 flex">
            {acaoExtra?.(atual)}
            {aoFavoritar && (
              <button type="button" onClick={() => void favoritar()} aria-pressed={Boolean(atual.favorito)} aria-label={atual.favorito ? 'Remover dos favoritos' : 'Marcar como favorito'} className="grid size-10 place-items-center rounded-xl text-cinza-400 hover:bg-lilas-50">
                <Star size={18} aria-hidden className={cn(atual.favorito && 'fill-rosa-300 text-rosa-400')} />
              </button>
            )}
          </div>
        </div>
        <div className="whitespace-pre-line text-lg text-roxo-900" data-testid="frente">{atual.frente}</div>
        {revelado && (
          <div className="mt-4 border-t border-lilas-100 pt-4">
            <div className="whitespace-pre-line text-lg font-medium text-roxo-700" data-testid="verso">{atual.verso}</div>
            {atual.explicacao && <p className="mt-3 whitespace-pre-line text-sm text-cinza-600">{atual.explicacao}</p>}
          </div>
        )}
      </Card>

      {falha && <p role="alert" className="mt-3 text-sm text-rosa-400">{falha}</p>}

      {!revelado ? (
        <Button className="mt-4 w-full" onClick={() => setRevelado(true)}><Eye size={18} aria-hidden /> Mostrar resposta</Button>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {notas.map((n, i) => (
            <button key={n} type="button" disabled={ocupado} onClick={() => void avaliar(n)} className={cn('flex min-h-16 flex-col items-center justify-center rounded-xl px-2 py-2 text-sm font-medium transition-colors disabled:opacity-50', estiloNota[n])}>
              <span>{rotuloNota[n]}</span>
              <span className="text-xs font-normal opacity-80">{livre ? `tecla ${i + 1}` : `${rotuloIntervalo(previsao[n])} · tecla ${i + 1}`}</span>
            </button>
          ))}
        </div>
      )}
      {!livre && revelado && <p className="mt-3 flex items-center gap-1.5 text-xs text-cinza-500"><Check size={14} aria-hidden /> O tempo em cada botão é quando o cartão volta a aparecer.</p>}
    </div>
  )
}
