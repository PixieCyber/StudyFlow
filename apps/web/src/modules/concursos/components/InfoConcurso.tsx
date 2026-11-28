import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarDays } from 'lucide-react'

/** Data da prova e contagem regressiva (calculada com a data de hoje do aparelho). */
export function DataProva({ data }: { data?: string }) {
  if (!data) return null
  const dia = parseISO(data)
  const faltam = differenceInCalendarDays(dia, new Date())
  const texto =
    faltam > 1 ? `faltam ${faltam} dias` : faltam === 1 ? 'amanhã' : faltam === 0 ? 'hoje' : 'prova realizada'
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-cinza-600">
      <CalendarDays size={14} aria-hidden />
      Prova em {format(dia, "d 'de' MMM 'de' yyyy", { locale: ptBR })} · {texto}
    </span>
  )
}

export function detalhesConcurso(c: { instituicao: string; cargo?: string; banca?: string }) {
  return [c.instituicao, c.cargo, c.banca && `Banca ${c.banca}`].filter(Boolean).join(' · ')
}
