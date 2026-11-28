import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { SeletorAssunto, SeletorDisciplina } from '@/modules/concursos/components/SeletoresConteudo'
import { useOpcoesConcurso } from '@/modules/concursos/hooks'
import { repositorios } from '@/repositories'
import type { DadosFlashcards } from './hooks'

const esquema = z.object({
  baralhoId: z.string().min(1, 'Escolha o baralho.'),
  frente: z.string().trim().min(1, 'Escreva a frente do cartão.').max(10000),
  verso: z.string().trim().min(1, 'Escreva o verso do cartão.').max(10000),
  explicacao: z.string().max(10000),
  concursoId: z.string(),
  disciplinaId: z.string(),
  topicoId: z.string(),
  banca: z.string().trim().max(120),
  tags: z.string().max(500),
  dificuldade: z.enum(['facil', 'media', 'dificil']),
  favorito: z.boolean(),
})
type Form = z.infer<typeof esquema>
const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())

export function CartaoFormDialog({ aberto, aoFechar, dados, cartao, baralhoInicial }: {
  aberto: boolean
  aoFechar: () => void
  dados: DadosFlashcards
  cartao?: RegistroLocal<'flashcard'>
  baralhoInicial?: string
}) {
  const [falha, setFalha] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(esquema) })

  useLayoutEffect(() => {
    if (!aberto) return
    setFalha(null)
    const baralho = dados.baralhos.find((b) => b.id === (cartao?.baralhoId ?? baralhoInicial))
    const concursoId = cartao?.concursoId ?? baralho?.concursoId ?? ''
    reset({
      baralhoId: cartao?.baralhoId ?? baralhoInicial ?? '',
      frente: cartao?.frente ?? '',
      verso: cartao?.verso ?? '',
      explicacao: cartao?.explicacao ?? '',
      concursoId,
      disciplinaId: cartao?.disciplinaId ?? '',
      topicoId: cartao?.topicoId ?? '',
      banca: cartao?.banca ?? dados.concursos.find((c) => c.id === concursoId)?.banca ?? '',
      tags: cartao?.tags.join(', ') ?? '',
      dificuldade: cartao?.dificuldade ?? 'media',
      favorito: cartao?.favorito ?? false,
    })
    // `dados` muda a cada alteração no banco; só importa o instante em que o diálogo abre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, cartao, baralhoInicial, reset])

  const concursoId = watch('concursoId') ?? ''
  const disciplinaId = watch('disciplinaId') ?? ''
  const topicoId = watch('topicoId') ?? ''
  const opcoes = useOpcoesConcurso(concursoId || undefined)

  const aoEscolherBaralho = (id: string) => {
    const b = dados.baralhos.find((x) => x.id === id)
    // Baralho de concurso define o concurso do cartão; nos demais, a escolha continua livre.
    if (b?.concursoId && b.concursoId !== concursoId) {
      setValue('concursoId', b.concursoId)
      setValue('disciplinaId', '')
      setValue('topicoId', '')
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={cartao ? 'Editar flashcard' : 'Novo flashcard'}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const tags = [...new Set(f.tags.split(',').map((t) => t.trim()).filter(Boolean))]
          const dadosCartao = {
            baralhoId: f.baralhoId,
            frente: f.frente.trim(),
            verso: f.verso.trim(),
            explicacao: vazio(f.explicacao),
            concursoId: f.concursoId || null,
            disciplinaId: f.concursoId && f.disciplinaId ? f.disciplinaId : null,
            topicoId: f.concursoId && f.disciplinaId && f.topicoId ? f.topicoId : null,
            banca: vazio(f.banca),
            tags,
            dificuldade: f.dificuldade,
            favorito: f.favorito,
          }
          try {
            if (cartao) await repositorios.flashcard.atualizar(cartao.id, dadosCartao)
            else await repositorios.flashcard.criar(dadosCartao)
            aoFechar()
          } catch {
            setFalha('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Baralho" erro={errors.baralhoId?.message} obrigatorio>
          {(p) => (
            <Select {...p} {...register('baralhoId', { onChange: (e) => aoEscolherBaralho(e.target.value) })}>
              <option value="">Escolha…</option>
              {dados.baralhos.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
            </Select>
          )}
        </Campo>
        <Campo rotulo="Frente (pergunta)" erro={errors.frente?.message} obrigatorio>{(p) => <Textarea {...p} rows={3} {...register('frente')} autoFocus />}</Campo>
        <Campo rotulo="Verso (resposta)" erro={errors.verso?.message} obrigatorio>{(p) => <Textarea {...p} rows={3} {...register('verso')} />}</Campo>
        <Campo rotulo="Explicação">{(p) => <Textarea {...p} {...register('explicacao')} />}</Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Concurso">
            {(p) => (
              <Select {...p} {...register('concursoId', { onChange: () => { setValue('disciplinaId', ''); setValue('topicoId', '') } })}>
                <option value="">Sem concurso</option>
                {dados.concursos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Select>
            )}
          </Campo>
          <Campo rotulo="Banca">{(p) => <Input {...p} {...register('banca')} />}</Campo>
          {concursoId && opcoes && (
            <>
              <SeletorDisciplina opcoes={opcoes} valor={disciplinaId} aoMudar={(v) => { setValue('disciplinaId', v); setValue('topicoId', '') }} />
              <SeletorAssunto opcoes={opcoes} disciplinaId={disciplinaId} valor={topicoId} aoMudar={(v) => setValue('topicoId', v)} />
            </>
          )}
          <Campo rotulo="Dificuldade">
            {(p) => (
              <Select {...p} {...register('dificuldade')}>
                <option value="facil">Fácil</option><option value="media">Média</option><option value="dificil">Difícil</option>
              </Select>
            )}
          </Campo>
          <Campo rotulo="Tags" dica="Separe por vírgula.">{(p) => <Input {...p} {...register('tags')} placeholder="lei seca, prazos" />}</Campo>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900">
          <input type="checkbox" className="size-4 accent-roxo-600" {...register('favorito')} /> Marcar como favorito
        </label>
        {falha && <p role="alert" className="text-sm text-rosa-400">{falha}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{cartao ? 'Salvar' : 'Criar flashcard'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
