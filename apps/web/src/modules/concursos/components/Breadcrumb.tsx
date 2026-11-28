import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Breadcrumb({ itens }: { itens: Array<{ rotulo: string; para?: string }> }) {
  return (
    <nav aria-label="Caminho" className="mb-3 text-sm text-cinza-500">
      <ol className="flex flex-wrap items-center gap-1">
        {itens.map((item, i) => (
          <li key={`${item.rotulo}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} aria-hidden />}
            {item.para ? (
              <Link to={item.para} className="hover:text-roxo-700 hover:underline">
                {item.rotulo}
              </Link>
            ) : (
              <span aria-current="page" className="text-roxo-900">
                {item.rotulo}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
