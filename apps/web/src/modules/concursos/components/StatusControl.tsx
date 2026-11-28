import { Check } from 'lucide-react'
import { estaEstudado, type StatusTopico } from '@/services/progresso'
import { cn } from '@/utils/cn'
import { rotuloStatus } from '../rotulos'

interface Props {
  nome: string
  status: StatusTopico
  aoMudar: (status: StatusTopico) => void
}

const corStatus: Record<StatusTopico, string> = {
  nao_iniciado: 'text-cinza-500 bg-white',
  em_andamento: 'text-roxo-700 bg-lilas-100',
  concluido: 'text-emerald-700 bg-emerald-50',
  revisar: 'text-roxo-900 bg-rosa-100',
}

/** Caixa de seleção (concluído ou não) + seletor dos quatro estados. */
export function CheckboxStatus({ nome, status, aoMudar }: Props) {
  const marcado = estaEstudado(status)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={marcado}
      aria-label={`${marcado ? 'Desmarcar' : 'Marcar'} "${nome}" como concluído`}
      onClick={() => aoMudar(marcado ? 'nao_iniciado' : 'concluido')}
      className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-lilas-50"
    >
      <span
        className={cn(
          'grid size-6 place-items-center rounded-lg border-2 transition-colors',
          marcado ? 'border-roxo-500 bg-roxo-500 text-white' : 'border-lilas-300 bg-white',
          status === 'revisar' && 'border-rosa-400 bg-rosa-400',
        )}
      >
        {marcado && <Check size={16} strokeWidth={3} aria-hidden />}
      </span>
    </button>
  )
}

export function SeletorStatus({ nome, status, aoMudar }: Props) {
  return (
    <select
      aria-label={`Situação de "${nome}"`}
      value={status}
      onChange={(e) => aoMudar(e.target.value as StatusTopico)}
      className={cn(
        'min-h-9 shrink-0 rounded-full border border-lilas-200 px-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-lilas-200',
        corStatus[status],
      )}
    >
      {(Object.keys(rotuloStatus) as StatusTopico[]).map((s) => (
        <option key={s} value={s}>
          {rotuloStatus[s]}
        </option>
      ))}
    </select>
  )
}
