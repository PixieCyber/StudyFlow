import { Timer } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { usePomodoro } from '@/modules/pomodoro/PomodoroContext'
import { formatarRelogio, restante, rotuloFase } from '@/services/pomodoro'

/** Faixa discreta com o tempo restante quando há um Pomodoro correndo e a usuária está em outra tela. */
export function MiniTimer() {
  const { estado, agora } = usePomodoro()
  const { pathname } = useLocation()
  if (estado.status === 'pronto' || pathname === '/pomodoro') return null
  return (
    <Link
      to="/pomodoro"
      className="flex items-center justify-center gap-2 bg-roxo-600 px-4 py-2 text-sm font-medium text-white"
      aria-label={`${rotuloFase[estado.fase]} ${estado.status === 'pausado' ? 'pausado' : 'em andamento'}, faltam ${formatarRelogio(restante(estado, agora))}. Abrir o Pomodoro`}
    >
      <Timer size={16} aria-hidden /> {rotuloFase[estado.fase]}{estado.status === 'pausado' ? ' (pausado)' : ''} · {formatarRelogio(restante(estado, agora))}
    </Link>
  )
}
