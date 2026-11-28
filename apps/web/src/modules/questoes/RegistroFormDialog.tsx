import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { SeletorAssunto, SeletorDisciplina } from '@/modules/concursos/components/SeletoresConteudo'
import type { OpcoesConcurso } from '@/modules/concursos/hooks'
import { repositorios } from '@/repositories'
import { hojeISO } from '@/utils/datas'

const inteiro = (msg: string) => z.string().trim().regex(/^\d+$/, msg)
const esquema = z
  .object({
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
    total: inteiro('Informe a quantidade.').refine((v) => Number(v) >= 1, 'Pelo menos 1 questão.'),
    acertos: inteiro('Informe os acertos.'),
    tempo: z.string().trim().refine((v) => v === '' || /^\d+$/.test(v), 'Minutos inteiros.'),
    disciplinaId: z.string(),
    topicoId: z.string(),
    banca: z.string().trim().max(120),
    fonte: z.string().trim().max(300),
  })
  .refine((f) => Number(f.acertos) <= Number(f.total), { message: 'Acertos não podem passar do total.', path: ['acertos'] })
type Form = z.infer<typeof esquema>
const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())

export function RegistroFormDialog({ aberto, aoFechar, concurso, opcoes, registro }: {
  aberto: boolean
  aoFechar: () => void
  concurso: RegistroLocal<'concurso'>
  opcoes: OpcoesConcurso
  registro?: RegistroLocal<'registroQuestoes'>
}) {
  const [falha, setFalha] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(esquema) })
  useLayoutEffect(() => {
    if (!aberto) return
    setFalha(null)
    reset({
      data: registro?.data ?? hojeISO(),
      total: registro ? String(registro.total) : '',
      acertos: registro ? String(registro.acertos) : '',
      tempo: registro?.tempoMinutos !== undefined ? String(registro.tempoMinutos) : '',
      disciplinaId: registro?.disciplinaId ?? '',
      topicoId: registro?.topicoId ?? '',
      banca: registro?.banca ?? concurso.banca ?? '',
      fonte: registro?.fonte ?? '',
    })
  }, [aberto, registro, concurso, reset])

  const total = Number(watch('total')) || 0
  const acertos = Number(watch('acertos')) || 0
  const disciplinaId = watch('disciplinaId') ?? ''

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={registro ? 'Editar registro' : 'Registrar questões'} descricao={concurso.nome}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const dados = {
            data: f.data,
            total: Number(f.total),
            acertos: Number(f.acertos),
            tempoMinutos: f.tempo ? Number(f.tempo) : undefined,
            disciplinaId: f.disciplinaId || null,
            topicoId: f.disciplinaId && f.topicoId ? f.topicoId : null,
            banca: vazio(f.banca),
            fonte: vazio(f.fonte),
          }
          try {
            if (registro) await repositorios.registroQuestoes.atualizar(registro.id, dados)
            else await repositorios.registroQuestoes.criar({ concursoId: concurso.id, ...dados })
            aoFechar()
          } catch {
            setFalha('Não foi possível salvar.')
          }
        })}
      >
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Questões" erro={errors.total?.message} obrigatorio>{(p) => <Input {...p} inputMode="numeric" {...register('total')} autoFocus />}</Campo>
          <Campo rotulo="Acertos" erro={errors.acertos?.message} obrigatorio>{(p) => <Input {...p} inputMode="numeric" {...register('acertos')} />}</Campo>
        </div>
        {total > 0 && acertos <= total && (
          <p className="rounded-2xl bg-lilas-50 px-3 py-2 text-sm text-cinza-600" aria-live="polite">
            {total - acertos} {total - acertos === 1 ? 'erro' : 'erros'} · taxa de acerto de {Math.round((acertos / total) * 100)}%
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Data" erro={errors.data?.message} obrigatorio>{(p) => <Input {...p} type="date" {...register('data')} />}</Campo>
          <Campo rotulo="Tempo gasto (min)" erro={errors.tempo?.message}>{(p) => <Input {...p} inputMode="numeric" {...register('tempo')} />}</Campo>
          <SeletorDisciplina opcoes={opcoes} valor={disciplinaId} aoMudar={(v) => { setValue('disciplinaId', v); setValue('topicoId', '') }} />
          <SeletorAssunto opcoes={opcoes} disciplinaId={disciplinaId} valor={watch('topicoId') ?? ''} aoMudar={(v) => setValue('topicoId', v)} />
          <Campo rotulo="Banca">{(p) => <Input {...p} {...register('banca')} />}</Campo>
          <Campo rotulo="Fonte">{(p) => <Input {...p} {...register('fonte')} placeholder="Ex.: TEC, livro, simulado" />}</Campo>
        </div>
        {falha && <p role="alert" className="text-sm text-rosa-400">{falha}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{registro ? 'Salvar' : 'Registrar'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
