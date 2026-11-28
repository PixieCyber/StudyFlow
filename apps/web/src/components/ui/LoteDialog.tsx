import { useLayoutEffect, useState, type FormEvent } from 'react'
import { interpretarLote } from '@/services/lote'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Campo, Textarea } from './Field'

interface Props {
  aberto: boolean
  titulo: string
  rotulo: string
  dica: string
  /** Sem níveis = cada linha vira um item do mesmo nível. */
  semNiveis?: boolean
  aoSalvar: (texto: string) => Promise<unknown>
  aoFechar: () => void
}

/** Cadastro de um ou vários itens de uma vez (uma linha por item), com prévia antes de gravar. */
export function LoteDialog({ aberto, titulo, rotulo, dica, semNiveis = false, aoSalvar, aoFechar }: Props) {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | undefined>()
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (aberto) {
      setTexto('')
      setErro(undefined)
    }
  }, [aberto])

  const itens = interpretarLote(texto, semNiveis)
  const totalSubs = itens.reduce((n, i) => n + i.subs.length, 0)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!itens.length) {
      setErro('Escreva pelo menos um item.')
      return
    }
    setOcupado(true)
    try {
      await aoSalvar(texto)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar. Tente novamente.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={titulo}>
      <form onSubmit={enviar} noValidate>
        <Campo rotulo={rotulo} erro={erro} dica={dica}>
          {(p) => (
            <Textarea {...p} autoFocus rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} className="font-mono text-[13px]" />
          )}
        </Campo>
        {itens.length > 0 && (
          <div className="mt-4 max-h-48 overflow-y-auto rounded-2xl bg-lilas-50 p-3">
            <p className="mb-2 text-xs font-medium text-cinza-600">
              Prévia: {itens.length} {itens.length === 1 ? 'item' : 'itens'}
              {totalSubs > 0 && ` e ${totalSubs} ${totalSubs === 1 ? 'subassunto' : 'subassuntos'}`}
            </p>
            <ul className="text-sm text-roxo-900">
              {itens.map((item, i) => (
                <li key={`${item.nome}-${i}`}>
                  {item.nome}
                  {item.subs.length > 0 && (
                    <ul className="ml-4 list-disc pl-3 text-cinza-600">
                      {item.subs.map((s, j) => (
                        <li key={`${s}-${j}`}>{s}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado || !itens.length}>
            Adicionar{itens.length ? ` (${itens.length + totalSubs})` : ''}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
