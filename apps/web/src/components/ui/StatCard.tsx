import { cn } from '@/utils/cn'

export function StatCard({ rotulo, valor, detalhe, className }: { rotulo: string; valor: string; detalhe?: string; className?: string }) {
  return (
    <div className={cn('rounded-card border border-lilas-100 bg-white p-4 shadow-suave', className)}>
      <p className="text-xs font-medium text-cinza-500">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold text-roxo-900">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-cinza-500">{detalhe}</p>}
    </div>
  )
}
