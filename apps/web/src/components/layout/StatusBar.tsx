import { CloudOff, Download, RefreshCw } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '@/components/ui/Button'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

/** Avisos globais: modo offline, nova versão disponível e instalação do app. */
export function StatusBar() {
  const online = useOnlineStatus()
  const { podeInstalar, instalar } = useInstallPrompt()
  const {
    needRefresh: [novaVersao],
    offlineReady: [prontoOffline, setProntoOffline],
    updateServiceWorker,
  } = useRegisterSW()

  return (
    <div className="flex flex-col">
      {!online && (
        <div role="status" className="flex items-center gap-2 bg-rosa-100 px-4 py-2 text-sm text-roxo-900">
          <CloudOff size={16} aria-hidden />
          <span>Você está offline. O app continua funcionando e suas alterações serão sincronizadas depois.</span>
        </div>
      )}
      {prontoOffline && (
        <div role="status" className="flex items-center justify-between gap-2 bg-lilas-100 px-4 py-2 text-sm text-roxo-900">
          <span>O StudyFlow já pode ser aberto sem internet neste aparelho.</span>
          <Button variante="fantasma" className="min-h-9 px-3" onClick={() => setProntoOffline(false)}>
            Ok
          </Button>
        </div>
      )}
      {novaVersao && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-lilas-200 px-4 py-2 text-sm text-roxo-900">
          <span>Nova versão disponível.</span>
          <Button variante="primario" className="min-h-9 px-3" onClick={() => updateServiceWorker(true)}>
            <RefreshCw size={14} aria-hidden /> Atualizar agora
          </Button>
        </div>
      )}
      {podeInstalar && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-rosa-50 px-4 py-2 text-sm text-roxo-900">
          <span>Instale o StudyFlow para abrir como aplicativo.</span>
          <Button variante="suave" className="min-h-9 px-3" onClick={instalar}>
            <Download size={14} aria-hidden /> Instalar
          </Button>
        </div>
      )}
    </div>
  )
}
