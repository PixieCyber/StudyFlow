import { Suspense, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { PomodoroProvider } from '@/modules/pomodoro/PomodoroContext'
import { lerPreferencia, salvarPreferencia } from '@/utils/storage'
import { BottomNav } from './BottomNav'
import { AvisoConflitos, SyncProvider } from '@/modules/sincronizacao/SyncContext'
import { Lembretes } from '@/modules/calendario/Lembretes'
import { MiniTimer } from './MiniTimer'
import { Sidebar } from './Sidebar'
import { StatusBar } from './StatusBar'

const CHAVE_SIDEBAR = 'studyflow:sidebar-recolhida'

export function AppLayout() {
  const [recolhida, setRecolhida] = useState(() => lerPreferencia(CHAVE_SIDEBAR) === '1')

  // Confere o tema gravado nas configurações (pode ter vindo de outro aparelho).
  useEffect(() => { void import('@/services/tema').then((m) => m.sincronizarTema()).catch(() => undefined) }, [])

  const alternar = () => {
    setRecolhida((atual) => {
      salvarPreferencia(CHAVE_SIDEBAR, atual ? '0' : '1')
      return !atual
    })
  }

  return (
    <SyncProvider>
    <PomodoroProvider>
    <div className="flex min-h-dvh">
      <Sidebar recolhida={recolhida} aoAlternar={alternar} />
      <div className="flex min-w-0 flex-1 flex-col">
        <StatusBar />
        <AvisoConflitos />
        <MiniTimer />
        <Lembretes />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-8">
          <Suspense fallback={<p className="py-10 text-center text-sm text-cinza-500">Carregando…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <BottomNav />
    </div>
    </PomodoroProvider>
    </SyncProvider>
  )
}
