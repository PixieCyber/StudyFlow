import {
  BookOpenCheck,
  CalendarDays,
  GraduationCap,
  Languages,
  Layers,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Settings,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react'

export interface ItemMenu {
  caminho: string
  rotulo: string
  icone: LucideIcon
  /** Aparece no menu inferior do celular; os demais ficam em "Mais". */
  principalNoCelular?: boolean
}

export const itensMenu: ItemMenu[] = [
  { caminho: '/', rotulo: 'Início', icone: LayoutDashboard, principalNoCelular: true },
  { caminho: '/concursos', rotulo: 'Concursos', icone: Target, principalNoCelular: true },
  { caminho: '/erros', rotulo: 'Caderno de erros', icone: BookOpenCheck },
  { caminho: '/questoes', rotulo: 'Questões', icone: ListChecks },
  { caminho: '/flashcards', rotulo: 'Flashcards', icone: Layers, principalNoCelular: true },
  { caminho: '/idiomas', rotulo: 'Idiomas', icone: Languages },
  { caminho: '/faculdade', rotulo: 'Faculdade e cursos', icone: GraduationCap },
  { caminho: '/calendario', rotulo: 'Calendário', icone: CalendarDays },
  { caminho: '/pomodoro', rotulo: 'Pomodoro', icone: Timer, principalNoCelular: true },
  { caminho: '/relatorios', rotulo: 'Relatórios', icone: LineChart },
  { caminho: '/configuracoes', rotulo: 'Configurações', icone: Settings },
]
