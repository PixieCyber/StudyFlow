import { useEffect, useState } from 'react'
import { Aviso } from '@/components/ui/Aviso'
import { lembretesDevidos } from '@/services/calendario'
import { lerPreferencia, salvarPreferencia } from '@/utils/storage'

const CHAVE = 'studyflow:lembretes-avisados'

/**
 * Lembretes de eventos: confere a cada 30 s, só enquanto o app está aberto (sem push no servidor).
 * Cada ocorrência avisa uma única vez; as já avisadas ficam em localStorage.
 */
export function Lembretes() {
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    const conferir = async () => {
      const { repositorios } = await import('@/repositories')
      const eventos = await repositorios.evento.listar((e) => e.lembreteMinutosAntes !== undefined)
      if (!ativo || !eventos.length) return
      const feitos: string[] = JSON.parse(lerPreferencia(CHAVE) ?? '[]')
      const novos = lembretesDevidos(eventos, new Date()).filter((l) => !feitos.includes(l.chave))
      if (!novos.length) return
      salvarPreferencia(CHAVE, JSON.stringify([...feitos, ...novos.map((n) => n.chave)].slice(-200)))
      const texto = novos.map((n) => `${n.titulo} às ${n.inicio.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`).join(' · ')
      setMsg(`Lembrete: ${texto}`)
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { new Notification('StudyFlow', { body: texto }) } catch { /* só via service worker em alguns navegadores */ }
      }
    }
    void conferir().catch(() => undefined)
    const id = window.setInterval(() => void conferir().catch(() => undefined), 30_000)
    return () => { ativo = false; window.clearInterval(id) }
  }, [])

  return <Aviso mensagem={msg} aoFechar={() => setMsg(null)} />
}
