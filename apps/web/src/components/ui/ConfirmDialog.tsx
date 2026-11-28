import { useState } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface Props {
  aberto: boolean
  titulo: string
  mensagem: string
  rotuloConfirmar?: string
  perigo?: boolean
  aoConfirmar: () => Promise<unknown> | void
  aoFechar: () => void
}

export function ConfirmDialog({
  aberto,
  titulo,
  mensagem,
  rotuloConfirmar = 'Confirmar',
  perigo = false,
  aoConfirmar,
  aoFechar,
}: Props) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const confirmar = async () => {
    setOcupado(true)
    setErro(null)
    try {
      await aoConfirmar()
      aoFechar()
    } catch {
      setErro('Não foi possível concluir. Tente novamente.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={titulo}>
      <p className="text-sm text-cinza-600">{mensagem}</p>
      {erro && <p role="alert" className="mt-3 text-sm text-rosa-400">{erro}</p>}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>
          Cancelar
        </Button>
        <Button
          variante="primario"
          onClick={confirmar}
          disabled={ocupado}
          className={perigo ? 'bg-rosa-400 hover:bg-rosa-300' : undefined}
        >
          {rotuloConfirmar}
        </Button>
      </div>
    </Dialog>
  )
}
