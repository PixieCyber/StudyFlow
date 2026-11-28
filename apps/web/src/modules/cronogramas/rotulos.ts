import type { StatusAula } from '@/services/progressoCronograma'

export const rotuloStatusAula: Record<StatusAula, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
}
export const ordemStatusAula: StatusAula[] = ['nao_iniciada', 'em_andamento', 'concluida']
