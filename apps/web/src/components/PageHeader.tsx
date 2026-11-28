import type { ReactNode } from 'react'

interface Props {
  titulo: string
  descricao?: string
  acoes?: ReactNode
}

export function PageHeader({ titulo, descricao, acoes }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-roxo-900">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-cinza-500">{descricao}</p>}
      </div>
      {acoes}
    </header>
  )
}
