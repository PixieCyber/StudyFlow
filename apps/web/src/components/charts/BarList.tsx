/** Lista de barras horizontais (legível no celular, sem eixo). */
export function BarList({ itens, rotulo, vazio = 'Sem dados ainda.', formatar = (v: number) => String(v) }: {
  itens: Array<{ chave: string; rotulo: string; valor: number; detalhe?: string }>
  rotulo: string
  vazio?: string
  formatar?: (v: number) => string
}) {
  if (!itens.length) return <p className="py-4 text-sm text-cinza-500">{vazio}</p>
  const max = Math.max(...itens.map((i) => i.valor), 1)
  return (
    <ul aria-label={rotulo} className="flex flex-col gap-2.5">
      {itens.map((i) => (
        <li key={i.chave}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-roxo-900">{i.rotulo}</span>
            <span className="shrink-0 font-medium text-roxo-700">
              {formatar(i.valor)}
              {i.detalhe && <span className="ml-1 text-xs font-normal text-cinza-500">{i.detalhe}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-lilas-100">
            <div className="h-full rounded-full bg-gradient-to-r from-rosa-300 to-roxo-500" style={{ width: `${(i.valor / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
