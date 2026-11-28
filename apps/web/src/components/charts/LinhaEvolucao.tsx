import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface Serie {
  chave: string
  nome: string
  cor: string
}

/** Gráfico de linha da evolução ao longo do tempo (Recharts), com as cores da paleta. */
export function LinhaEvolucao<T extends object>({ dados, eixoX, series, sufixo = '', maximo, titulo }: {
  dados: T[]
  eixoX: string
  series: Serie[]
  sufixo?: string
  maximo?: number
  titulo: string
}) {
  if (dados.length < 2) {
    return <p className="py-4 text-sm text-cinza-500">O gráfico aparece quando houver registros em pelo menos dois períodos.</p>
  }
  return (
    <div role="img" aria-label={titulo} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="#f1eafd" vertical={false} />
          <XAxis dataKey={eixoX as string} tick={{ fontSize: 11, fill: '#8a8498' }} tickLine={false} axisLine={{ stroke: '#e2d5fa' }} />
          <YAxis tick={{ fontSize: 11, fill: '#8a8498' }} tickLine={false} axisLine={false} domain={[0, maximo ?? 'auto']} unit={sufixo} />
          <Tooltip
            formatter={(v) => `${Math.round(Number(v))}${sufixo}`}
            contentStyle={{ borderRadius: 12, border: '1px solid #e2d5fa', fontSize: 12 }}
          />
          {series.map((s) => (
            <Line key={s.chave} type="monotone" dataKey={s.chave} name={s.nome} stroke={s.cor} strokeWidth={2.5} dot={{ r: 3 }} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
