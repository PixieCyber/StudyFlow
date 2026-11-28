import { CheckCircle2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

/** Mensagem curta de confirmação que some sozinha depois de alguns segundos. */
export function Aviso({ mensagem, aoFechar }: { mensagem: string | null; aoFechar: () => void }) {
  // Guarda a função numa ref para o tempo não reiniciar a cada nova renderização da página.
  const fechar = useRef(aoFechar)
  fechar.current = aoFechar
  useEffect(() => {
    if (!mensagem) return
    const id = window.setTimeout(() => fechar.current(), 4000)
    return () => window.clearTimeout(id)
  }, [mensagem])
  if (!mensagem) return null
  return (
    <div role="status" className="animate-entrada fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-roxo-900 px-4 py-3 text-sm text-white shadow-suave md:bottom-6">
      <CheckCircle2 size={18} aria-hidden className="shrink-0 text-rosa-300" />
      <span className="flex-1">{mensagem}</span>
      <button type="button" onClick={aoFechar} aria-label="Fechar aviso" className="grid size-8 place-items-center rounded-lg hover:bg-white/10">
        <X size={16} />
      </button>
    </div>
  )
}
