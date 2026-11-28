import { Volume2 } from 'lucide-react'
import { codigoVoz } from '@/services/idiomas'

/** Fala o texto com a voz do navegador (Web Speech API). Nada é gravado nem enviado. Some se o navegador não tiver voz. */
export function BotaoOuvir({ texto, codigo, rotulo = 'Ouvir pronúncia' }: { texto: string; codigo: string; rotulo?: string }) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  return (
    <button
      type="button"
      aria-label={rotulo}
      onClick={() => {
        window.speechSynthesis.cancel()
        const fala = new SpeechSynthesisUtterance(texto)
        fala.lang = codigoVoz(codigo)
        window.speechSynthesis.speak(fala)
      }}
      className="grid size-10 shrink-0 place-items-center rounded-xl text-cinza-500 hover:bg-lilas-50 hover:text-roxo-700"
    >
      <Volume2 size={18} aria-hidden />
    </button>
  )
}
