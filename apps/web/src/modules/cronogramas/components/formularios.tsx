import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import type { StatusAula } from '@/services/progressoCronograma'
import { ordemStatusAula, rotuloStatusAula } from '../rotulos'

const texto = (max: number) => z.string().trim().max(max)
const data = z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida.')
const numero = (msg: string) =>
  z.string().trim().refine((v) => v === '' || (!Number.isNaN(Number(v.replace(',', '.'))) && Number(v.replace(',', '.')) >= 0), msg)
const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())
const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
const periodoValido = (f: { inicio: string; fim: string }) => !f.inicio || !f.fim || f.inicio <= f.fim

function Rodape({ ocupado, aoFechar, rotulo, erro }: { ocupado: boolean; aoFechar: () => void; rotulo: string; erro: string | null }) {
  return (
    <>
      {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
        <Button type="submit" disabled={ocupado}>{rotulo}</Button>
      </div>
    </>
  )
}

function Grade({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>
}

/* ---------- Cronograma ---------- */
const esquemaCronograma = z
  .object({ nome: z.string().trim().min(1, 'Informe o nome.').max(200), inicio: data, fim: data, observacoes: texto(5000) })
  .refine(periodoValido, { message: 'O fim deve ser depois do início.', path: ['fim'] })

export function CronogramaFormDialog({ aberto, aoFechar, concursoId, cronograma, aoCriar }: {
  aberto: boolean
  aoFechar: () => void
  concursoId: string
  cronograma?: RegistroLocal<'cronograma'>
  aoCriar?: (id: string) => void
}) {
  const [erro, setErro] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof esquemaCronograma>>({
    resolver: zodResolver(esquemaCronograma),
  })
  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    reset({ nome: cronograma?.nome ?? '', inicio: cronograma?.periodoInicio ?? '', fim: cronograma?.periodoFim ?? '', observacoes: cronograma?.observacoes ?? '' })
  }, [aberto, cronograma, reset])

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={cronograma ? 'Editar cronograma' : 'Novo cronograma'}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const dados = { nome: f.nome, periodoInicio: vazio(f.inicio), periodoFim: vazio(f.fim), observacoes: vazio(f.observacoes) }
          try {
            if (cronograma) await repositorios.cronograma.atualizar(cronograma.id, dados)
            else aoCriar?.((await repositorios.cronograma.criar({ concursoId, ...dados })).id)
            aoFechar()
          } catch {
            setErro('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Nome" erro={errors.nome?.message} obrigatorio dica="Ex.: Cronograma Banestes — Turma de janeiro">
          {(p) => <Input {...p} {...register('nome')} autoFocus />}
        </Campo>
        <Grade>
          <Campo rotulo="Início" erro={errors.inicio?.message}>{(p) => <Input {...p} type="date" {...register('inicio')} />}</Campo>
          <Campo rotulo="Fim" erro={errors.fim?.message}>{(p) => <Input {...p} type="date" {...register('fim')} />}</Campo>
        </Grade>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} {...register('observacoes')} />}</Campo>
        <Rodape ocupado={isSubmitting} aoFechar={aoFechar} erro={erro} rotulo={cronograma ? 'Salvar' : 'Criar cronograma'} />
      </form>
    </Dialog>
  )
}

/* ---------- Módulo ---------- */
const esquemaModulo = z
  .object({
    nome: z.string().trim().min(1, 'Informe o nome do módulo.').max(100),
    inicio: data,
    fim: data,
    carga: numero('Informe um número de horas.'),
    meta: texto(500),
    observacoes: texto(5000),
  })
  .refine(periodoValido, { message: 'O fim deve ser depois do início.', path: ['fim'] })

export function ModuloFormDialog({ aberto, aoFechar, cronograma, modulo, proximaOrdem }: {
  aberto: boolean
  aoFechar: () => void
  cronograma: RegistroLocal<'cronograma'>
  modulo?: RegistroLocal<'modulo'>
  proximaOrdem: number
}) {
  const [erro, setErro] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof esquemaModulo>>({
    resolver: zodResolver(esquemaModulo),
  })
  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    reset({
      nome: modulo?.nome ?? '',
      inicio: modulo?.periodoInicio ?? '',
      fim: modulo?.periodoFim ?? '',
      carga: modulo?.cargaHorariaHoras !== undefined ? String(modulo.cargaHorariaHoras) : '',
      meta: modulo?.meta ?? '',
      observacoes: modulo?.observacoes ?? '',
    })
  }, [aberto, modulo, reset])

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={modulo ? 'Editar módulo' : 'Novo módulo'}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const dados = {
            nome: f.nome,
            periodoInicio: vazio(f.inicio),
            periodoFim: vazio(f.fim),
            cargaHorariaHoras: num(f.carga),
            meta: vazio(f.meta),
            observacoes: vazio(f.observacoes),
          }
          try {
            if (modulo) await repositorios.modulo.atualizar(modulo.id, dados)
            else await repositorios.modulo.criar({ concursoId: cronograma.concursoId, cronogramaId: cronograma.id, ordem: proximaOrdem, ...dados })
            aoFechar()
          } catch {
            setErro('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Nome" erro={errors.nome?.message} obrigatorio dica="Ex.: B1, I2, A1, Revisão, Simulados">
          {(p) => <Input {...p} {...register('nome')} autoFocus />}
        </Campo>
        <Grade>
          <Campo rotulo="Início" erro={errors.inicio?.message}>{(p) => <Input {...p} type="date" {...register('inicio')} />}</Campo>
          <Campo rotulo="Fim" erro={errors.fim?.message}>{(p) => <Input {...p} type="date" {...register('fim')} />}</Campo>
          <Campo rotulo="Carga horária (horas)" erro={errors.carga?.message}>
            {(p) => <Input {...p} inputMode="decimal" {...register('carga')} />}
          </Campo>
          <Campo rotulo="Meta">{(p) => <Input {...p} {...register('meta')} placeholder="Ex.: terminar até 15/01" />}</Campo>
        </Grade>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} {...register('observacoes')} />}</Campo>
        <Rodape ocupado={isSubmitting} aoFechar={aoFechar} erro={erro} rotulo={modulo ? 'Salvar' : 'Criar módulo'} />
      </form>
    </Dialog>
  )
}

/* ---------- Disciplina do módulo ---------- */
export function DisciplinaModuloDialog({ aberto, aoFechar, modulo, disciplinasEdital, proximaOrdem }: {
  aberto: boolean
  aoFechar: () => void
  modulo: RegistroLocal<'modulo'> | null
  disciplinasEdital: Array<{ id: string; nome: string; edital: string }>
  proximaOrdem: number
}) {
  const [disciplinaId, setDisciplinaId] = useState('')
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  useLayoutEffect(() => {
    if (aberto) {
      setDisciplinaId('')
      setNome('')
      setErro(null)
    }
  }, [aberto])

  const editais = [...new Set(disciplinasEdital.map((d) => d.edital))]

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={`Disciplina no módulo ${modulo?.nome ?? ''}`} descricao="Vincule a uma disciplina do edital ou digite um nome livre.">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!modulo) return
          const nomeFinal = nome.trim() || disciplinasEdital.find((d) => d.id === disciplinaId)?.nome || ''
          if (!nomeFinal) return setErro('Escolha uma disciplina do edital ou digite um nome.')
          setOcupado(true)
          try {
            await repositorios.moduloDisciplina.criar({
              concursoId: modulo.concursoId,
              moduloId: modulo.id,
              disciplinaId: disciplinaId || null,
              nome: nomeFinal,
              ordem: proximaOrdem,
            })
            aoFechar()
          } catch {
            setErro('Não foi possível salvar.')
          } finally {
            setOcupado(false)
          }
        }}
      >
        <Campo rotulo="Disciplina do edital" dica={disciplinasEdital.length ? undefined : 'Este concurso ainda não tem disciplinas em editais.'}>
          {(p) => (
            <Select {...p} value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)} disabled={!disciplinasEdital.length}>
              <option value="">Nenhuma (nome livre)</option>
              {editais.map((ed) => (
                <optgroup key={ed} label={ed}>
                  {disciplinasEdital.filter((d) => d.edital === ed).map((d) => (
                    <option key={d.id} value={d.id}>{d.nome}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Campo>
        <Campo rotulo="Nome" dica={disciplinaId ? 'Deixe em branco para usar o nome da disciplina do edital.' : 'Ex.: Português, Simulado 1'}>
          {(p) => <Input {...p} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={200} />}
        </Campo>
        <Rodape ocupado={ocupado} aoFechar={aoFechar} erro={erro} rotulo="Adicionar" />
      </form>
    </Dialog>
  )
}

/* ---------- Aula ---------- */
const esquemaAula = z.object({
  titulo: z.string().trim().min(1, 'Informe o título.').max(300),
  descricao: texto(5000),
  duracao: numero('Informe a duração em minutos.'),
  dataPrevista: data,
  status: z.enum(['nao_iniciada', 'em_andamento', 'concluida']),
  observacoes: texto(5000),
  link: z.string().trim().refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'Use um endereço começando com http:// ou https://'),
})

export function AulaFormDialog({ aberto, aoFechar, aula }: { aberto: boolean; aoFechar: () => void; aula: RegistroLocal<'aula'> | null }) {
  const [erro, setErro] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof esquemaAula>>({
    resolver: zodResolver(esquemaAula),
  })
  useLayoutEffect(() => {
    if (!aberto || !aula) return
    setErro(null)
    reset({
      titulo: aula.titulo,
      descricao: aula.descricao ?? '',
      duracao: aula.duracaoMinutos !== undefined ? String(aula.duracaoMinutos) : '',
      dataPrevista: aula.dataPrevista ?? '',
      status: aula.status,
      observacoes: aula.observacoes ?? '',
      link: aula.link ?? '',
    })
  }, [aberto, aula, reset])

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo="Aula">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          if (!aula) return
          try {
            await repositorios.aula.atualizar(aula.id, {
              titulo: f.titulo,
              descricao: vazio(f.descricao),
              duracaoMinutos: f.duracao.trim() === '' ? undefined : Math.round(Number(f.duracao.replace(',', '.'))),
              dataPrevista: vazio(f.dataPrevista),
              status: f.status as StatusAula,
              observacoes: vazio(f.observacoes),
              link: vazio(f.link),
            })
            aoFechar()
          } catch {
            setErro('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Título" erro={errors.titulo?.message} obrigatorio>{(p) => <Input {...p} {...register('titulo')} autoFocus />}</Campo>
        <Campo rotulo="Descrição">{(p) => <Textarea {...p} {...register('descricao')} />}</Campo>
        <Grade>
          <Campo rotulo="Duração estimada (min)" erro={errors.duracao?.message}>{(p) => <Input {...p} inputMode="numeric" {...register('duracao')} />}</Campo>
          <Campo rotulo="Data prevista" erro={errors.dataPrevista?.message}>{(p) => <Input {...p} type="date" {...register('dataPrevista')} />}</Campo>
        </Grade>
        <Campo rotulo="Situação">
          {(p) => (
            <Select {...p} {...register('status')}>
              {ordemStatusAula.map((s) => <option key={s} value={s}>{rotuloStatusAula[s]}</option>)}
            </Select>
          )}
        </Campo>
        <Campo rotulo="Link externo" erro={errors.link?.message}>{(p) => <Input {...p} type="url" inputMode="url" {...register('link')} placeholder="https://" />}</Campo>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} {...register('observacoes')} />}</Campo>
        <Rodape ocupado={isSubmitting} aoFechar={aoFechar} erro={erro} rotulo="Salvar aula" />
      </form>
    </Dialog>
  )
}
