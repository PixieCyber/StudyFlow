import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { itensMenu } from '@/app/navigation'
import { cn } from '@/utils/cn'

/** Menu inferior do celular. "Mais" abre uma folha com as demais áreas. */
export function BottomNav() {
  const [aberto, setAberto] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setAberto(false), [pathname])

  const principais = itensMenu.filter((i) => i.principalNoCelular)
  const outros = itensMenu.filter((i) => !i.principalNoCelular)

  return (
    <>
      {aberto && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-roxo-900/30"
            onClick={() => setAberto(false)}
          />
          <div
            role="dialog"
            aria-label="Mais áreas"
            className="animate-entrada absolute inset-x-0 bottom-0 max-h-[75dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-24 shadow-suave"
          >
            <div className="mb-3 flex items-center justify-between px-2">
              <p className="font-semibold text-roxo-900">Mais áreas</p>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setAberto(false)}
                className="grid size-11 place-items-center rounded-xl text-cinza-500 hover:bg-lilas-50"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {outros.map(({ caminho, rotulo, icone: Icone }) => (
                <NavLink
                  key={caminho}
                  to={caminho}
                  className="flex min-h-14 items-center gap-3 rounded-2xl bg-lilas-50 px-4 text-sm font-medium text-roxo-700"
                >
                  <Icone size={20} aria-hidden />
                  {rotulo}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navegação principal"
        className="pb-safe fixed inset-x-0 bottom-0 z-50 border-t border-lilas-100 bg-white/95 backdrop-blur md:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-around px-1">
          {principais.map(({ caminho, rotulo, icone: Icone }) => (
            <li key={caminho} className="flex-1">
              <NavLink
                to={caminho}
                end={caminho === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                    isActive ? 'text-roxo-700' : 'text-cinza-500',
                  )
                }
              >
                <Icone size={22} aria-hidden />
                {rotulo}
              </NavLink>
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setAberto((v) => !v)}
              aria-expanded={aberto}
              className="flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-cinza-500"
            >
              <Menu size={22} aria-hidden />
              Mais
            </button>
          </li>
        </ul>
      </nav>
    </>
  )
}
