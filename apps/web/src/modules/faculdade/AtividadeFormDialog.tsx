import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { rotuloTipoAtividade } from '@/services/faculdade'
import { deCampoDataHora, paraCampoDataHora } from './hooks'

type Tipo = keyof typeof rotuloTipoAtividade
const numero = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))

export function AtividadeFormDialog({ aberto, aoFechar, cursoId, disciplinas, disciplinaInicial, atividade }: {
  aberto: boolean
  aoFechar: () => void
  cursoId: string
  disciplinas: Array<RegistroLocal<'disciplinaCurso'>>
  disciplinaInicial?: string
  atividade?: RegistroLocal<'atividade'>
}) {
  const [disciplinaId, setDisciplinaId] = useState('')
  const [tipo, setTipo] = useState<Tipo>('trabalho')
  const [titulo, setTitulo] = useState('')
  const [prazo, setPrazo] = useState('')
  const [nota, setNota] = useState('')
  const [maxima, setMaxima] = useState('')
  const [concluida, setConcluida] = useState(false)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    setDisciplinaId(atividade?.disciplinaCursoId ?? disciplinaInicial ?? disciplinas[0]?.id ?? '')
    setTipo(atividade?.tipo ?? 'trabalho')
    setTitulo(atividade?.titulo ?? '')
    setPrazo(paraCampoDataHora(atividade?.prazo))
    setNota(atividade?.nota !== undefined ? String(atividade.nota).replace('.', ',') : '')
    setMaxima(atividade?.notaMaxima !== undefined ? String(atividade.notaMaxima).replace('.', ',') : '')
    setConcluida(atividade?.concluida ?? false)
    setObs(atividade?.observacoes ?? '')
  }, [aberto, atividade, disciplinaInicial, disciplinas])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const n = numero(nota)
    const m = numero(maxima)
    if (!disciplinaId) return setErro('Escolha a disciplina.')
    if (!titulo.trim()) return setErro('Informe o título.')
    if ((n !== undefined && (Number.isNaN(n) || n < 0)) || (m !== undefined && (Number.isNaN(m) || m <= 0))) return setErro('Notas devem ser números; a nota máxima precisa ser maior que zero.')
    if (n !== undefined && n > (m ?? 10)) return setErro('A nota não pode passar da nota máxima.')
    setOcupado(true)
    try {
      const dados = { cursoId, disciplinaCursoId: disciplinaId, tipo, titulo: titulo.trim(), prazo: deCampoDataHora(prazo), nota: n, notaMaxima: m, concluida, observacoes: obs.trim() || undefined }
      if (atividade) await repositorios.atividade.atualizar(atividade.id, dados)
      else await repositorios.atividade.criar(dados)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={atividade ? 'Editar atividade' : 'Nova atividade'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Disciplina" obrigatorio>{(p) => <Select {...p} value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)}>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select>}</Campo>
          <Campo rotulo="Tipo">{(p) => <Select {...p} value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>{(Object.keys(rotuloTipoAtividade) as Tipo[]).map((t) => <option key={t} value={t}>{rotuloTipoAtividade[t]}</option>)}</Select>}</Campo>
        </div>
        <Campo rotulo="Título" obrigatorio>{(p) => <Input {...p} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} autoFocus />}</Campo>
        <Campo rotulo="Prazo ou data">{(p) => <Input {...p} type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} />}</Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Nota">{(p) => <Input {...p} inputMode="decimal" value={nota} onChange={(e) => setNota(e.target.value)} />}</Campo>
          <Campo rotulo="Nota máxima" dica="Sem valor, conta como 10.">{(p) => <Input {...p} inputMode="decimal" value={maxima} onChange={(e) => setMaxima(e.target.value)} />}</Campo>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900"><input type="checkbox" className="size-4 accent-roxo-600" checked={concluida} onChange={(e) => setConcluida(e.target.checked)} /> Concluída</label>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} value={obs} onChange={(e) => setObs(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{atividade ? 'Salvar' : 'Adicionar atividade'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
