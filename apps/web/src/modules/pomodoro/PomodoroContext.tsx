import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  aplicarConfig, CONFIG_PADRAO, encerrarFase, formatarRelogio, type ConfigPomodoro, estadoInicial, iniciar, lerEstado, pausar, restante, retomar, rotuloFase, terminou,
  vincular, type EstadoPomodoro, type Vinculo,
} from '@/services/pomodoro'
import { Aviso } from '@/components/ui/Aviso'
import { lerPreferencia, salvarPreferencia } from '@/utils/storage'

const CHAVE = 'studyflow:pomodoro'

interface Contexto {
  estado: EstadoPomodoro
  agora: number
  aviso: string | null
  limparAviso: () => void
  iniciar: () => void
  pausar: () => void
  retomar: () => void
  /** Encerra o foco antes do fim (grava a sessão se passou de 1 minuto) ou pula a pausa. */
  encerrar: () => void
  vincular: (v: Vinculo) => void
  /** Aplica as durações das configurações à fase que ainda não começou. */
  aplicarConfig: (c: ConfigPomodoro) => void
}

const Ctx = createContext<Contexto | null>(null)

export function usePomodoro(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('usePomodoro fora do PomodoroProvider')
  return c
}

function bipe() {
  try {
    const ctx = new AudioContext()
    for (const [i, freq] of [880, 660, 880].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = freq
      g.gain.value = 0.05
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.25)
      o.stop(ctx.currentTime + i * 0.25 + 0.18)
    }
    setTimeout(() => void ctx.close(), 1500)
  } catch {
    /* sem áudio: o aviso na tela basta */
  }
}

/**
 * Guarda o estado do Pomodoro (no aparelho, para sobreviver a recarregar a página) e cuida de acabar
 * as fases mesmo quando a usuária está em outra tela. Só funciona com o aplicativo aberto.
 */
export function PomodoroProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoPomodoro>(() => lerEstado(lerPreferencia(CHAVE)) ?? estadoInicial())
  const [agora, setAgora] = useState(() => Date.now())
  const [aviso, setAviso] = useState<string | null>(null)
  const tituloBase = useRef(document.title)
  const ocupado = useRef(false)
  const ref = useRef(estado)
  ref.current = estado

  const atualizar = useCallback((novo: EstadoPomodoro) => {
    ref.current = novo
    setEstado(novo)
    salvarPreferencia(CHAVE, JSON.stringify(novo))
  }, [])

  // Outra aba do mesmo aparelho mudou o estado.
  useEffect(() => {
    const aoMudar = (e: StorageEvent) => {
      if (e.key !== CHAVE) return
      const novo = lerEstado(e.newValue)
      if (novo) {
        ref.current = novo
        setEstado(novo)
      }
    }
    window.addEventListener('storage', aoMudar)
    return () => window.removeEventListener('storage', aoMudar)
  }, [])

  const finalizar = useCallback(async (completo: boolean) => {
    if (ocupado.current) return
    ocupado.current = true
    try {
      const executar = async () => {
        // Relê o estado guardado: se outra aba já terminou esta fase, não grava duas vezes.
        const atual = lerEstado(lerPreferencia(CHAVE)) ?? ref.current
        if (completo && !terminou(atual, Date.now())) return
        const { configPomodoro, gravarSessao } = await import('./dados')
        const { pomodoro, notificar } = await configPomodoro()
        const r = encerrarFase(atual, Date.now(), pomodoro, completo)
        atualizar(r.estado)
        if (r.sessao) await gravarSessao(r.sessao)
        if (completo) {
          const msg = atual.fase === 'foco' ? `Foco concluído! Hora da ${rotuloFase[r.estado.fase].toLowerCase()}.` : 'Pausa terminada. Pronto para o próximo foco?'
          setAviso(msg)
          bipe()
          if (notificar && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification('StudyFlow', { body: msg }) } catch { /* alguns navegadores só permitem via service worker */ }
          }
        } else if (atual.fase === 'foco' && !r.sessao) {
          setAviso('Foco encerrado com menos de 1 minuto: não foi registrado.')
        }
      }
      if (navigator.locks) await navigator.locks.request('studyflow-pomodoro', executar)
      else await executar()
    } catch {
      setAviso('Não foi possível registrar a sessão. Tente encerrar de novo.')
    } finally {
      ocupado.current = false
    }
  }, [atualizar])

  // Relógio: confere o tempo a cada 250 ms e quando a aba volta a ficar visível.
  useEffect(() => {
    const tick = () => {
      const t = Date.now()
      setAgora(t)
      if (terminou(ref.current, t)) void finalizar(true)
    }
    tick()
    const id = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [finalizar])

  // Título da aba mostra o tempo que falta enquanto roda.
  useEffect(() => {
    document.title = estado.status === 'rodando' ? `${formatarRelogio(restante(estado, agora))} · ${rotuloFase[estado.fase]} — ${tituloBase.current}` : tituloBase.current
  }, [estado, agora])
  useEffect(() => () => { document.title = tituloBase.current }, [])

  // Ao abrir o aplicativo, a fase que ainda não começou passa a usar as durações configuradas.
  useEffect(() => {
    void import('./dados').then(async (m) => {
      const { pomodoro } = await m.configPomodoro()
      atualizar(aplicarConfig(ref.current, pomodoro))
    }).catch(() => undefined)
  }, [atualizar])

  const valor = useMemo<Contexto>(() => ({
    estado,
    agora,
    aviso,
    limparAviso: () => setAviso(null),
    iniciar: () => atualizar(iniciar(ref.current, Date.now())),
    pausar: () => atualizar(pausar(ref.current, Date.now())),
    retomar: () => atualizar(retomar(ref.current, Date.now())),
    encerrar: () => void finalizar(false),
    vincular: (v) => atualizar(vincular(ref.current, v)),
    aplicarConfig: (c) => atualizar(aplicarConfig(ref.current, c)),
  }), [estado, agora, aviso, atualizar, finalizar])

  return (
    <Ctx.Provider value={valor}>
      {children}
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
    </Ctx.Provider>
  )
}

export { CONFIG_PADRAO }
