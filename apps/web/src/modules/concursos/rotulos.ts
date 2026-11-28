import type { TomBadge } from '@/components/ui/Badge'
import type { StatusTopico } from '@/services/progresso'

export const rotuloSituacao = {
  planejado: 'Planejado',
  em_andamento: 'Estudando',
  aguardando_prova: 'Aguardando prova',
  concluido: 'Concluído',
} as const

export type Situacao = keyof typeof rotuloSituacao

export const tomSituacao: Record<Situacao, TomBadge> = {
  planejado: 'cinza',
  em_andamento: 'lilas',
  aguardando_prova: 'rosa',
  concluido: 'verde',
}

export const rotuloStatus: Record<StatusTopico, string> = {
  nao_iniciado: 'Não iniciado',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  revisar: 'Revisar',
}
