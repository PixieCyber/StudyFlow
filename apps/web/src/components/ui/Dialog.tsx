import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  aberto: boolean
  aoFechar: () => void
  titulo: string
  descricao?: string
  children: ReactNode
}

/** Janela modal acessível (elemento <dialog> nativo: foco preso, tecla Esc e fundo escurecido). */
export function Dialog({ aberto, aoFechar, titulo, descricao, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  // Os formulários preenchem os valores iniciais em useLayoutEffect, antes deste efeito:
  // assim o diálogo só aparece com os campos já prontos e nada do que for digitado é apagado.
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        aoFechar()
      }}
      aria-label={titulo}
      className="m-auto max-h-[90dvh] w-[min(100%-1.5rem,34rem)] overflow-y-auto rounded-3xl border border-lilas-100 bg-white p-0 text-roxo-900 shadow-suave backdrop:bg-roxo-900/30 backdrop:backdrop-blur-[2px]"
    >
      {aberto && (
        <div className="animate-entrada p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{titulo}</h2>
              {descricao && <p className="mt-1 text-sm text-cinza-500">{descricao}</p>}
            </div>
            <button
              type="button"
              onClick={aoFechar}
              aria-label="Fechar"
              className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-xl text-cinza-500 hover:bg-lilas-50"
            >
              <X size={20} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
