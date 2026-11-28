import { lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { NotFoundPage } from '@/pages/NotFoundPage'

// Páginas carregadas sob demanda (o service worker guarda todas para uso offline).
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ConcursoPage = lazy(() => import('@/modules/concursos/pages/ConcursoPage').then((m) => ({ default: m.ConcursoPage })))
const ConcursosPage = lazy(() => import('@/modules/concursos/pages/ConcursosPage').then((m) => ({ default: m.ConcursosPage })))
const EditalPage = lazy(() => import('@/modules/concursos/pages/EditalPage').then((m) => ({ default: m.EditalPage })))
const CronogramaPage = lazy(() => import('@/modules/cronogramas/pages/CronogramaPage').then((m) => ({ default: m.CronogramaPage })))
const FlashcardsPage = lazy(() => import('@/modules/flashcards/pages/FlashcardsPage').then((m) => ({ default: m.FlashcardsPage })))
const EstudarPage = lazy(() => import('@/modules/flashcards/pages/EstudarPage').then((m) => ({ default: m.EstudarPage })))
const PomodoroPage = lazy(() => import('@/modules/pomodoro/PomodoroPage').then((m) => ({ default: m.PomodoroPage })))
const IdiomasPage = lazy(() => import('@/modules/idiomas/pages/IdiomasPage').then((m) => ({ default: m.IdiomasPage })))
const IdiomaPage = lazy(() => import('@/modules/idiomas/pages/IdiomaPage').then((m) => ({ default: m.IdiomaPage })))
const EstudarVocabularioPage = lazy(() => import('@/modules/idiomas/pages/EstudarVocabularioPage').then((m) => ({ default: m.EstudarVocabularioPage })))
const FaculdadePage = lazy(() => import('@/modules/faculdade/pages/FaculdadePage').then((m) => ({ default: m.FaculdadePage })))
const CursoPage = lazy(() => import('@/modules/faculdade/pages/CursoPage').then((m) => ({ default: m.CursoPage })))
const CalendarioPage = lazy(() => import('@/modules/calendario/pages/CalendarioPage').then((m) => ({ default: m.CalendarioPage })))
const RelatoriosPage = lazy(() => import('@/modules/relatorios/RelatoriosPage').then((m) => ({ default: m.RelatoriosPage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const ErrosPage = lazy(() => import('@/modules/questoes/PaginasGerais').then((m) => ({ default: m.ErrosPage })))
const QuestoesPage = lazy(() => import('@/modules/questoes/PaginasGerais').then((m) => ({ default: m.QuestoesPage })))

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="concursos" element={<ConcursosPage />} />
          <Route path="concursos/:concursoId" element={<ConcursoPage />} />
          <Route path="concursos/:concursoId/editais/:editalId" element={<EditalPage />} />
          <Route path="concursos/:concursoId/cronogramas/:cronogramaId" element={<CronogramaPage />} />
          <Route path="flashcards" element={<FlashcardsPage />} />
          <Route path="flashcards/estudar" element={<EstudarPage />} />
          <Route path="pomodoro" element={<PomodoroPage />} />
          <Route path="idiomas" element={<IdiomasPage />} />
          <Route path="idiomas/:idiomaId" element={<IdiomaPage />} />
          <Route path="idiomas/:idiomaId/estudar" element={<EstudarVocabularioPage />} />
          <Route path="faculdade" element={<FaculdadePage />} />
          <Route path="faculdade/:cursoId" element={<CursoPage />} />
          <Route path="calendario" element={<CalendarioPage />} />
          <Route path="relatorios" element={<RelatoriosPage />} />
          <Route path="erros" element={<ErrosPage />} />
          <Route path="questoes" element={<QuestoesPage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
