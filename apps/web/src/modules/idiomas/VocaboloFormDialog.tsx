import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { ehMandarim, rotuloTom } from '@/services/idiomas'

const esquema = z.object({
  palavra: z.string().trim().min(1, 'Informe a palavra.').max(300),
  traducao: z.string().trim().min(1, 'Informe a tradução.').max(500),
  pronuncia: z.string().trim().max(200),
  exemplo: z.string().max(2000),
  categoria: z.string().trim().max(80),
  dificuldade: z.enum(['facil', 'media', 'dificil']),
  observacoes: z.string().max(2000),
  hanzi: z.string().trim().max(100),
  pinyin: z.string().trim().max(200),
  tom: z.string(),
  radical: z.string().trim().max(50),
})
type Form = z.infer<typeof esquema>
const vazio = (v: string) => (v.trim() === '' ? undefined : v.trim())

export function VocaboloFormDialog({ aberto, aoFechar, idioma, vocabulo, categorias }: {
  aberto: boolean
  aoFechar: () => void
  idioma: RegistroLocal<'idioma'>
  vocabulo?: RegistroLocal<'vocabulo'>
  categorias: string[]
}) {
  const [falha, setFalha] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(esquema) })
  const mandarim = ehMandarim(idioma.codigo)

  useLayoutEffect(() => {
    if (!aberto) return
    setFalha(null)
    reset({
      palavra: vocabulo?.palavra ?? '', traducao: vocabulo?.traducao ?? '', pronuncia: vocabulo?.pronuncia ?? '', exemplo: vocabulo?.exemplo ?? '',
      categoria: vocabulo?.categoria ?? '', dificuldade: vocabulo?.dificuldade ?? 'media', observacoes: vocabulo?.observacoes ?? '',
      hanzi: vocabulo?.hanzi ?? '', pinyin: vocabulo?.pinyin ?? '', tom: vocabulo?.tom !== undefined ? String(vocabulo.tom) : '', radical: vocabulo?.radical ?? '',
    })
  }, [aberto, vocabulo, reset])

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={vocabulo ? 'Editar palavra' : 'Nova palavra'} descricao={idioma.nome}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          const dados = {
            idiomaId: idioma.id,
            palavra: f.palavra.trim(), traducao: f.traducao.trim(), pronuncia: vazio(f.pronuncia), exemplo: vazio(f.exemplo),
            categoria: vazio(f.categoria), dificuldade: f.dificuldade, observacoes: vazio(f.observacoes),
            ...(mandarim ? { hanzi: vazio(f.hanzi), pinyin: vazio(f.pinyin), tom: f.tom === '' ? undefined : Number(f.tom), radical: vazio(f.radical) } : {}),
          }
          try {
            if (vocabulo) await repositorios.vocabulo.atualizar(vocabulo.id, dados)
            else await repositorios.vocabulo.criar(dados)
            aoFechar()
          } catch {
            setFalha('Não foi possível salvar.')
          }
        })}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Palavra" erro={errors.palavra?.message} obrigatorio dica={mandarim ? 'Como você a escreve ou lê. Hanzi e pinyin ficam abaixo.' : undefined}>{(p) => <Input {...p} {...register('palavra')} autoFocus />}</Campo>
          <Campo rotulo="Tradução" erro={errors.traducao?.message} obrigatorio>{(p) => <Input {...p} {...register('traducao')} />}</Campo>
        </div>
        {mandarim && (
          <div className="grid gap-4 rounded-xl bg-lilas-50 p-3 sm:grid-cols-2">
            <Campo rotulo="Hanzi (caracteres)">{(p) => <Input {...p} lang="zh" {...register('hanzi')} />}</Campo>
            <Campo rotulo="Pinyin">{(p) => <Input {...p} {...register('pinyin')} placeholder="nǐ hǎo" />}</Campo>
            <Campo rotulo="Tom">
              {(p) => (
                <Select {...p} {...register('tom')}>
                  <option value="">Não informar</option>
                  {rotuloTom.map((t, i) => <option key={i} value={i}>{i === 0 ? 'Neutro (0)' : `${i} — ${t}`}</option>)}
                </Select>
              )}
            </Campo>
            <Campo rotulo="Radical">{(p) => <Input {...p} lang="zh" {...register('radical')} />}</Campo>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Pronúncia" dica="Como se fala, escrito do seu jeito.">{(p) => <Input {...p} {...register('pronuncia')} />}</Campo>
          <Campo rotulo="Categoria">
            {(p) => <><Input {...p} list="categorias-vocabulo" {...register('categoria')} placeholder="Ex.: verbos, comida" /><datalist id="categorias-vocabulo">{categorias.map((c) => <option key={c} value={c} />)}</datalist></>}
          </Campo>
          <Campo rotulo="Dificuldade">
            {(p) => <Select {...p} {...register('dificuldade')}><option value="facil">Fácil</option><option value="media">Média</option><option value="dificil">Difícil</option></Select>}
          </Campo>
        </div>
        <Campo rotulo="Frase de exemplo">{(p) => <Textarea {...p} rows={2} {...register('exemplo')} />}</Campo>
        <Campo rotulo="Observações">{(p) => <Textarea {...p} rows={2} {...register('observacoes')} />}</Campo>
        {falha && <p role="alert" className="text-sm text-rosa-400">{falha}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{vocabulo ? 'Salvar' : 'Adicionar palavra'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
