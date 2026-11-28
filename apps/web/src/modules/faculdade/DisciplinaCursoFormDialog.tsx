import { Plus, X } from 'lucide-react'
import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'

type Material = { titulo: string; url: string }

/** Aceita "exemplo.com/a" e completa com https://. */
const normalizarUrl = (u: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`)

export function DisciplinaCursoFormDialog({ aberto, aoFechar, cursoId, disciplina }: {
  aberto: boolean
  aoFechar: () => void
  cursoId: string
  disciplina?: RegistroLocal<'disciplinaCurso'>
}) {
  const [nome, setNome] = useState('')
  const [professor, setProfessor] = useState('')
  const [semestre, setSemestre] = useState('')
  const [carga, setCarga] = useState('')
  const [materiais, setMateriais] = useState<Material[]>([])
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    setNome(disciplina?.nome ?? '')
    setProfessor(disciplina?.professor ?? '')
    setSemestre(disciplina?.semestre ?? '')
    setCarga(disciplina?.cargaHorariaHoras !== undefined ? String(disciplina.cargaHorariaHoras) : '')
    setMateriais(disciplina?.materiais ?? [])
    setObs(disciplina?.observacoes ?? '')
  }, [aberto, disciplina])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const horas = carga.trim() === '' ? undefined : Number(carga.replace(',', '.'))
    if (!nome.trim()) return setErro('Informe o nome da disciplina.')
    if (horas !== undefined && (Number.isNaN(horas) || horas < 0)) return setErro('A carga horária deve ser um número positivo.')
    const preenchidos = materiais.filter((m) => m.url.trim() || m.titulo.trim())
    if (preenchidos.some((m) => !m.url.trim())) return setErro('Todo material precisa de um link.')
    const lista = preenchidos.map((m) => ({ titulo: m.titulo.trim() || m.url.trim(), url: normalizarUrl(m.url) }))
    try {
      for (const m of lista) new URL(m.url)
    } catch {
      return setErro('Um dos links de material não é válido.')
    }
    setOcupado(true)
    try {
      const dados = { cursoId, nome: nome.trim(), professor: professor.trim() || undefined, semestre: semestre.trim() || undefined, cargaHorariaHoras: horas, materiais: lista, observacoes: obs.trim() || undefined }
      if (disciplina) await repositorios.disciplinaCurso.atualizar(disciplina.id, dados)
      else await repositorios.disciplinaCurso.criar(dados)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={disciplina ? 'Editar disciplina' : 'Nova disciplina'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <Campo rotulo="Nome" obrigatorio>{(p) => <Input {...p} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={150} autoFocus />}</Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Professor">{(p) => <Input {...p} value={professor} onChange={(e) => setProfessor(e.target.value)} />}</Campo>
          <Campo rotulo="Semestre" dica="Ex.: 2026.1, 3º">{(p) => <Input {...p} value={semestre} onChange={(e) => setSemestre(e.target.value)} maxLength={30} />}</Campo>
          <Campo rotulo="Carga horária (h)">{(p) => <Input {...p} inputMode="decimal" value={carga} onChange={(e) => setCarga(e.target.value)} />}</Campo>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-roxo-900">Materiais (links)</legend>
          {materiais.map((m, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`Título do material ${i + 1}`} placeholder="Título" value={m.titulo} onChange={(e) => setMateriais(materiais.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} />
              <Input aria-label={`Link do material ${i + 1}`} placeholder="https://…" value={m.url} onChange={(e) => setMateriais(materiais.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
              <button type="button" aria-label={`Remover material ${i + 1}`} onClick={() => setMateriais(materiais.filter((_, j) => j !== i))} className="grid size-11 shrink-0 place-items-center rounded-xl text-cinza-500 hover:bg-lilas-50"><X size={18} aria-hidden /></button>
            </div>
          ))}
          <Button variante="suave" className="self-start" onClick={() => setMateriais([...materiais, { titulo: '', url: '' }])}><Plus size={16} aria-hidden /> Adicionar material</Button>
        </fieldset>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} value={obs} onChange={(e) => setObs(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{disciplina ? 'Salvar' : 'Adicionar disciplina'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
