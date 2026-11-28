import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'

export function CursoFormDialog({ aberto, aoFechar, curso, tipoInicial, aoCriar }: {
  aberto: boolean
  aoFechar: () => void
  curso?: RegistroLocal<'curso'>
  tipoInicial?: 'graduacao' | 'livre'
  aoCriar?: (id: string) => void
}) {
  const [tipo, setTipo] = useState<'graduacao' | 'livre'>('graduacao')
  const [nome, setNome] = useState('')
  const [instituicao, setInstituicao] = useState('')
  const [carga, setCarga] = useState('')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    setTipo(curso?.tipo ?? tipoInicial ?? 'graduacao')
    setNome(curso?.nome ?? '')
    setInstituicao(curso?.instituicao ?? '')
    setCarga(curso?.cargaHorariaHoras !== undefined ? String(curso.cargaHorariaHoras) : '')
    setObs(curso?.observacoes ?? '')
  }, [aberto, curso, tipoInicial])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const horas = carga.trim() === '' ? undefined : Number(carga.replace(',', '.'))
    if (!nome.trim()) return setErro('Informe o nome.')
    if (horas !== undefined && (Number.isNaN(horas) || horas < 0)) return setErro('A carga horária deve ser um número positivo.')
    setOcupado(true)
    try {
      const dados = { tipo, nome: nome.trim(), instituicao: instituicao.trim() || undefined, cargaHorariaHoras: horas, observacoes: obs.trim() || undefined }
      if (curso) await repositorios.curso.atualizar(curso.id, dados)
      else aoCriar?.((await repositorios.curso.criar(dados)).id)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={curso ? 'Editar' : tipo === 'graduacao' ? 'Nova graduação' : 'Novo curso'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <Campo rotulo="Tipo">{(p) => <Select {...p} value={tipo} onChange={(e) => setTipo(e.target.value as 'graduacao' | 'livre')} disabled={Boolean(curso)}><option value="graduacao">Faculdade (graduação)</option><option value="livre">Curso livre</option></Select>}</Campo>
        <Campo rotulo="Nome" obrigatorio>{(p) => <Input {...p} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={150} autoFocus />}</Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Instituição">{(p) => <Input {...p} value={instituicao} onChange={(e) => setInstituicao(e.target.value)} maxLength={150} />}</Campo>
          <Campo rotulo="Carga horária (horas)">{(p) => <Input {...p} inputMode="decimal" value={carga} onChange={(e) => setCarga(e.target.value)} />}</Campo>
        </div>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} value={obs} onChange={(e) => setObs(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{curso ? 'Salvar' : 'Criar'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
