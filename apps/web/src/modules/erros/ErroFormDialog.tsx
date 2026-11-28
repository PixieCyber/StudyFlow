import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { SeletorAssunto, SeletorDisciplina } from '@/modules/concursos/components/SeletoresConteudo'
import type { OpcoesConcurso } from '@/modules/concursos/hooks'
import { repositorios } from '@/repositories'
import { letra, rotuloMotivo, type Motivo } from '@/services/erros'
import { hojeISO } from '@/utils/datas'

const esquema = z.object({
  enunciado: z.string().trim().min(1, 'Informe o enunciado.').max(20000),
  alternativas: z.string().max(20000),
  respostaEscolhida: z.string().trim().max(500),
  respostaCorreta: z.string().trim().max(500),
  explicacao: z.string().max(20000),
  disciplinaId: z.string(),
  topicoId: z.string(),
  banca: z.string().trim().max(120),
  fonte: z.string().trim().max(300),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
  motivo: z.enum(Object.keys(rotuloMotivo) as [Motivo, ...Motivo[]], { message: 'Escolha o motivo do erro.' }),
  dificuldade: z.enum(['facil', 'media', 'dificil']),
  situacaoRevisao: z.enum(['pendente', 'revisado', 'dominado']),
  observacoes: z.string().max(5000),
})
type Form = z.infer<typeof esquema>
const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())

export function ErroFormDialog({ aberto, aoFechar, concurso, opcoes, erro }: {
  aberto: boolean
  aoFechar: () => void
  concurso: RegistroLocal<'concurso'>
  opcoes: OpcoesConcurso
  erro?: RegistroLocal<'erro'>
}) {
  const [falha, setFalha] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(esquema) })

  useLayoutEffect(() => {
    if (!aberto) return
    setFalha(null)
    reset({
      enunciado: erro?.enunciado ?? '',
      alternativas: erro?.alternativas.join('\n') ?? '',
      respostaEscolhida: erro?.respostaEscolhida ?? '',
      respostaCorreta: erro?.respostaCorreta ?? '',
      explicacao: erro?.explicacao ?? '',
      disciplinaId: erro?.disciplinaId ?? '',
      topicoId: erro?.topicoId ?? '',
      banca: erro?.banca ?? concurso.banca ?? '',
      fonte: erro?.fonte ?? '',
      data: erro?.data ?? hojeISO(),
      motivo: erro?.motivo,
      dificuldade: erro?.dificuldade ?? 'media',
      situacaoRevisao: erro?.situacaoRevisao ?? 'pendente',
      observacoes: erro?.observacoes ?? '',
    })
  }, [aberto, erro, concurso, reset])

  const alternativas = (watch('alternativas') ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  const disciplinaId = watch('disciplinaId') ?? ''
  const topicoId = watch('topicoId') ?? ''

  const campoResposta = (nome: 'respostaEscolhida' | 'respostaCorreta', rotulo: string) => (
    <Campo rotulo={rotulo}>
      {(p) =>
        alternativas.length ? (
          <Select {...p} {...register(nome)}>
            <option value="">—</option>
            {alternativas.map((a, i) => <option key={i} value={letra(i)}>{letra(i)}) {a.length > 40 ? `${a.slice(0, 40)}…` : a}</option>)}
          </Select>
        ) : (
          <Input {...p} {...register(nome)} placeholder="Ex.: C, Certo, Errado" />
        )
      }
    </Campo>
  )

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={erro ? 'Editar erro' : 'Registrar erro'} descricao={concurso.nome}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const dados = {
            enunciado: f.enunciado.trim(),
            alternativas,
            respostaEscolhida: vazio(f.respostaEscolhida),
            respostaCorreta: vazio(f.respostaCorreta),
            explicacao: vazio(f.explicacao),
            disciplinaId: f.disciplinaId || null,
            topicoId: f.disciplinaId && f.topicoId ? f.topicoId : null,
            banca: vazio(f.banca),
            fonte: vazio(f.fonte),
            data: f.data,
            motivo: f.motivo,
            dificuldade: f.dificuldade,
            situacaoRevisao: f.situacaoRevisao,
            observacoes: vazio(f.observacoes),
          }
          try {
            if (erro) await repositorios.erro.atualizar(erro.id, dados)
            else await repositorios.erro.criar({ concursoId: concurso.id, ...dados })
            aoFechar()
          } catch {
            setFalha('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Enunciado" erro={errors.enunciado?.message} obrigatorio>{(p) => <Textarea {...p} rows={4} {...register('enunciado')} autoFocus />}</Campo>
        <Campo rotulo="Alternativas" dica="Uma por linha, na ordem (A, B, C…). Deixe vazio em questões de certo/errado.">
          {(p) => <Textarea {...p} rows={4} {...register('alternativas')} />}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          {campoResposta('respostaEscolhida', 'Resposta escolhida')}
          {campoResposta('respostaCorreta', 'Resposta correta')}
        </div>
        <Campo rotulo="Explicação">{(p) => <Textarea {...p} {...register('explicacao')} />}</Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <SeletorDisciplina opcoes={opcoes} valor={disciplinaId} aoMudar={(v) => { setValue('disciplinaId', v); setValue('topicoId', '') }} />
          <SeletorAssunto opcoes={opcoes} disciplinaId={disciplinaId} valor={topicoId} aoMudar={(v) => setValue('topicoId', v)} />
          <Campo rotulo="Motivo do erro" erro={errors.motivo?.message} obrigatorio>
            {(p) => (
              <Select {...p} {...register('motivo')}>
                <option value="">Escolha…</option>
                {(Object.keys(rotuloMotivo) as Motivo[]).map((m) => <option key={m} value={m}>{rotuloMotivo[m]}</option>)}
              </Select>
            )}
          </Campo>
          <Campo rotulo="Data" erro={errors.data?.message} obrigatorio>{(p) => <Input {...p} type="date" {...register('data')} />}</Campo>
          <Campo rotulo="Banca">{(p) => <Input {...p} {...register('banca')} />}</Campo>
          <Campo rotulo="Fonte da questão">{(p) => <Input {...p} {...register('fonte')} placeholder="Ex.: TEC, Qconcursos, simulado 3" />}</Campo>
          <Campo rotulo="Dificuldade">
            {(p) => (
              <Select {...p} {...register('dificuldade')}>
                <option value="facil">Fácil</option><option value="media">Média</option><option value="dificil">Difícil</option>
              </Select>
            )}
          </Campo>
          <Campo rotulo="Situação de revisão">
            {(p) => (
              <Select {...p} {...register('situacaoRevisao')}>
                <option value="pendente">Pendente</option><option value="revisado">Revisado</option><option value="dominado">Dominado</option>
              </Select>
            )}
          </Campo>
        </div>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} {...register('observacoes')} />}</Campo>
        {falha && <p role="alert" className="text-sm text-rosa-400">{falha}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{erro ? 'Salvar' : 'Registrar erro'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
