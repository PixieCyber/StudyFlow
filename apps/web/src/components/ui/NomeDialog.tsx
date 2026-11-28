import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Campo, Input } from './Field'

interface Props {
  aberto: boolean
  titulo: string
  rotulo: string
  valorInicial?: string
  rotuloSalvar?: string
  aoSalvar: (nome: string) => Promise<unknown>
  aoFechar: () => void
}

/** Diálogo de um único campo de texto, usado para criar e renomear editais, disciplinas e assuntos. */
export function NomeDialog({ aberto, titulo, rotulo, valorInicial = '', rotuloSalvar = 'Salvar', aoSalvar, aoFechar }: Props) {
  const [nome, setNome] = useState(valorInicial)
  const [erro, setErro] = useState<string | undefined>()
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (aberto) {
      setNome(valorInicial)
      setErro(undefined)
    }
  }, [aberto, valorInicial])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const valor = nome.trim()
    if (!valor) {
      setErro('Informe um nome.')
      return
    }
    setOcupado(true)
    try {
      await aoSalvar(valor)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar. Tente novamente.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={titulo}>
      <form onSubmit={enviar} noValidate>
        <Campo rotulo={rotulo} erro={erro} obrigatorio>
          {(p) => <Input {...p} autoFocus value={nome} onChange={(e) => setNome(e.target.value)} maxLength={200} />}
        </Campo>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado}>
            {rotuloSalvar}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
