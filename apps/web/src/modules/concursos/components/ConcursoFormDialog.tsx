import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { rotuloSituacao, type Situacao } from '../rotulos'

const esquema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do concurso.').max(200),
  instituicao: z.string().trim().min(1, 'Informe a instituição.').max(200),
  cargo: z.string().trim().max(200),
  banca: z.string().trim().max(120),
  dataProva: z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida.'),
  situacao: z.enum(['planejado', 'em_andamento', 'aguardando_prova', 'concluido']),
  observacoes: z.string().max(5000),
})
type Formulario = z.infer<typeof esquema>

const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())

interface Props {
  aberto: boolean
  aoFechar: () => void
  /** Sem concurso = criar; com concurso = editar. */
  concurso?: RegistroLocal<'concurso'>
  aoCriar?: (id: string) => void
}

export function ConcursoFormDialog({ aberto, aoFechar, concurso, aoCriar }: Props) {
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Formulario>({ resolver: zodResolver(esquema) })

  useLayoutEffect(() => {
    if (!aberto) return
    setErroGeral(null)
    reset({
      nome: concurso?.nome ?? '',
      instituicao: concurso?.instituicao ?? '',
      cargo: concurso?.cargo ?? '',
      banca: concurso?.banca ?? '',
      dataProva: concurso?.dataProva ?? '',
      situacao: concurso?.situacao ?? 'planejado',
      observacoes: concurso?.observacoes ?? '',
    })
  }, [aberto, concurso, reset])

  const salvar = async (f: Formulario) => {
    const dados = {
      nome: f.nome,
      instituicao: f.instituicao,
      cargo: vazio(f.cargo),
      banca: vazio(f.banca),
      dataProva: vazio(f.dataProva),
      situacao: f.situacao,
      observacoes: vazio(f.observacoes),
    }
    try {
      if (concurso) {
        await repositorios.concurso.atualizar(concurso.id, dados)
      } else {
        const novo = await repositorios.concurso.criar(dados)
        aoCriar?.(novo.id)
      }
      aoFechar()
    } catch {
      setErroGeral('Não foi possível salvar. Confira os dados e tente novamente.')
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={concurso ? 'Editar concurso' : 'Novo concurso'}>
      <form onSubmit={handleSubmit(salvar)} noValidate className="flex flex-col gap-4">
        <Campo rotulo="Nome" erro={errors.nome?.message} obrigatorio dica="Ex.: Banestes 2026 — Analista">
          {(p) => <Input {...p} {...register('nome')} autoFocus />}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Instituição" erro={errors.instituicao?.message} obrigatorio>
            {(p) => <Input {...p} {...register('instituicao')} />}
          </Campo>
          <Campo rotulo="Cargo" erro={errors.cargo?.message}>
            {(p) => <Input {...p} {...register('cargo')} />}
          </Campo>
          <Campo rotulo="Banca" erro={errors.banca?.message}>
            {(p) => <Input {...p} {...register('banca')} placeholder="Ex.: Cesgranrio" />}
          </Campo>
          <Campo rotulo="Data da prova" erro={errors.dataProva?.message}>
            {(p) => <Input {...p} type="date" {...register('dataProva')} />}
          </Campo>
        </div>
        <Campo rotulo="Situação" erro={errors.situacao?.message}>
          {(p) => (
            <Select {...p} {...register('situacao')}>
              {(Object.keys(rotuloSituacao) as Situacao[]).map((s) => (
                <option key={s} value={s}>
                  {rotuloSituacao[s]}
                </option>
              ))}
            </Select>
          )}
        </Campo>
        <Campo rotulo="Observações" erro={errors.observacoes?.message}>
          {(p) => <Textarea {...p} {...register('observacoes')} />}
        </Campo>
        {erroGeral && (
          <p role="alert" className="text-sm text-rosa-400">
            {erroGeral}
          </p>
        )}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {concurso ? 'Salvar alterações' : 'Criar concurso'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
