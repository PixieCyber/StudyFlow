import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { itensMenu } from '@/app/navigation'
import { cn } from '@/utils/cn'
import { Logo } from './Logo'

interface Props {
  recolhida: boolean
  aoAlternar: () => void
}

/** Sidebar recolhível, usada em telas médias e grandes. */
export function Sidebar({ recolhida, aoAlternar }: Props) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-lilas-100 bg-white py-5 transition-[width] duration-200 md:flex',
        recolhida ? 'w-20 px-3' : 'w-64 px-4',
      )}
    >
      <div className={cn('mb-6 flex items-center', recolhida ? 'justify-center' : 'px-2')}>
        <Logo compacto={recolhida} />
      </div>

      <nav aria-label="Navegação principal" className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {itensMenu.map(({ caminho, rotulo, icone: Icone }) => (
          <NavLink
            key={caminho}
            to={caminho}
            end={caminho === '/'}
            title={recolhida ? rotulo : undefined}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                recolhida && 'justify-center px-0',
                isActive ? 'bg-lilas-100 text-roxo-700' : 'text-cinza-600 hover:bg-lilas-50 hover:text-roxo-700',
              )
            }
          >
            <Icone size={20} aria-hidden />
            <span className={cn(recolhida && 'sr-only')}>{rotulo}</span>
          </NavLink>
        ))}
      </nav>

      <button
        type="button"
        onClick={aoAlternar}
        aria-label={recolhida ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm text-cinza-500 hover:bg-lilas-50"
      >
        {recolhida ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
        {!recolhida && <span>Recolher</span>}
      </button>
    </aside>
  )
}
