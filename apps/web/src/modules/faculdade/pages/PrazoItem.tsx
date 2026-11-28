import { CalendarClock } from 'lucide-react'
import { Badge, type TomBadge } from '@/components/ui/Badge'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { rotuloTipoAtividade, situacaoPrazo, type SituacaoPrazo } from '@/services/faculdade'

const tom: Record<SituacaoPrazo, TomBadge> = { atrasado: 'rosa', hoje: 'roxo', proximo: 'lilas', futuro: 'cinza' }
const texto: Record<SituacaoPrazo, string> = { atrasado: 'Atrasado', hoje: 'Hoje', proximo: 'Próximos dias', futuro: 'Mais adiante' }

/** Linha de uma atividade pendente com prazo; marcar como concluída tira ela da lista de prazos. */
export function PrazoItem({ atividade, hoje, detalhe }: { atividade: RegistroLocal<'atividade'>; hoje: string; detalhe: string }) {
  const s = situacaoPrazo(atividade.prazo!, hoje)
  return (
    <li className="flex items-center gap-3 rounded-xl bg-lilas-50 px-3 py-2 text-sm">
      <input
        type="checkbox"
        aria-label={`Marcar "${atividade.titulo}" como concluída`}
        className="size-5 shrink-0 accent-roxo-600"
        checked={atividade.concluida}
        onChange={() => void repositorios.atividade.atualizar(atividade.id, { concluida: true })}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-roxo-900">{atividade.titulo} <span className="text-xs text-cinza-500">· {rotuloTipoAtividade[atividade.tipo]}</span></p>
        <p className="flex items-center gap-1 truncate text-xs text-cinza-500"><CalendarClock size={12} aria-hidden /> {new Date(atividade.prazo!).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} · {detalhe}</p>
      </div>
      <Badge tom={tom[s]}>{texto[s]}</Badge>
    </li>
  )
}
