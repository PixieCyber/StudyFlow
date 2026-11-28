import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'

export const rotuloTipoNota = { gramatica: 'Gramática', exercicio: 'Exercício', anotacao: 'Anotação' } as const
type Tipo = keyof typeof rotuloTipoNota

export function NotaFormDialog({ aberto, aoFechar, idiomaId, nota, tipoInicial }: {
  aberto: boolean
  aoFechar: () => void
  idiomaId: string
  nota?: RegistroLocal<'notaIdioma'>
  tipoInicial?: Tipo
}) {
  const [tipo, setTipo] = useState<Tipo>('anotacao')
  const [titulo, setTitulo] = useState('')
  const [conteudo, setConteudo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    setTipo(nota?.tipo ?? tipoInicial ?? 'anotacao')
    setTitulo(nota?.titulo ?? '')
    setConteudo(nota?.conteudo ?? '')
  }, [aberto, nota, tipoInicial])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return setErro('Informe o título.')
    setOcupado(true)
    try {
      if (nota) await repositorios.notaIdioma.atualizar(nota.id, { tipo, titulo: titulo.trim(), conteudo })
      else await repositorios.notaIdioma.criar({ idiomaId, tipo, titulo: titulo.trim(), conteudo })
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={nota ? 'Editar nota' : 'Nova nota'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Campo rotulo="Tipo">{(p) => <Select {...p} value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>{(Object.keys(rotuloTipoNota) as Tipo[]).map((t) => <option key={t} value={t}>{rotuloTipoNota[t]}</option>)}</Select>}</Campo>
          <Campo rotulo="Título" obrigatorio>{(p) => <Input {...p} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} autoFocus />}</Campo>
        </div>
        <Campo rotulo="Conteúdo">{(p) => <Textarea {...p} rows={8} value={conteudo} onChange={(e) => setConteudo(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{nota ? 'Salvar' : 'Criar nota'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
