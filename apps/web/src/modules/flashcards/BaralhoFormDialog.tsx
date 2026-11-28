import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import type { DadosFlashcards } from './hooks'

const esquema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do baralho.').max(120),
  tipo: z.enum(['nenhum', 'concurso', 'curso', 'idioma']),
  vinculoId: z.string(),
})
type Form = z.infer<typeof esquema>

/** Um baralho pode ficar solto ou ligado a um concurso, a um curso ou a um idioma. */
export function BaralhoFormDialog({ aberto, aoFechar, dados, baralho }: {
  aberto: boolean
  aoFechar: () => void
  dados: DadosFlashcards
  baralho?: RegistroLocal<'baralho'>
}) {
  const [falha, setFalha] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(esquema) })

  useLayoutEffect(() => {
    if (!aberto) return
    setFalha(null)
    const tipo = baralho?.concursoId ? 'concurso' : baralho?.cursoId ? 'curso' : baralho?.idiomaId ? 'idioma' : 'nenhum'
    reset({ nome: baralho?.nome ?? '', tipo, vinculoId: baralho?.concursoId ?? baralho?.cursoId ?? baralho?.idiomaId ?? '' })
  }, [aberto, baralho, reset])

  const tipo = watch('tipo') ?? 'nenhum'
  const opcoes = tipo === 'concurso' ? dados.concursos : tipo === 'curso' ? dados.cursos : tipo === 'idioma' ? dados.idiomas : []

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={baralho ? 'Editar baralho' : 'Novo baralho'}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (f) => {
          if (f.tipo !== 'nenhum' && !f.vinculoId) {
            setFalha('Escolha a que o baralho está ligado ou use "Sem vínculo".')
            return
          }
          const dadosBaralho = {
            nome: f.nome.trim(),
            concursoId: f.tipo === 'concurso' ? f.vinculoId : null,
            cursoId: f.tipo === 'curso' ? f.vinculoId : null,
            idiomaId: f.tipo === 'idioma' ? f.vinculoId : null,
          }
          try {
            if (baralho) await repositorios.baralho.atualizar(baralho.id, dadosBaralho)
            else await repositorios.baralho.criar(dadosBaralho)
            aoFechar()
          } catch {
            setFalha('Não foi possível salvar.')
          }
        })}
      >
        <Campo rotulo="Nome" erro={errors.nome?.message} obrigatorio>{(p) => <Input {...p} {...register('nome')} autoFocus />}</Campo>
        <Campo rotulo="Ligado a">
          {(p) => (
            <Select {...p} {...register('tipo', { onChange: () => setValue('vinculoId', '') })}>
              <option value="nenhum">Sem vínculo</option>
              <option value="concurso">Concurso</option>
              <option value="curso">Curso ou faculdade</option>
              <option value="idioma">Idioma</option>
            </Select>
          )}
        </Campo>
        {tipo !== 'nenhum' && (
          <Campo
            rotulo={tipo === 'concurso' ? 'Concurso' : tipo === 'curso' ? 'Curso' : 'Idioma'}
            dica={opcoes.length ? undefined : 'Ainda não há registros desse tipo. Cadastre primeiro ou escolha "Sem vínculo".'}
          >
            {(p) => (
              <Select {...p} {...register('vinculoId')} disabled={!opcoes.length}>
                <option value="">Escolha…</option>
                {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </Select>
            )}
          </Campo>
        )}
        {falha && <p role="alert" className="text-sm text-rosa-400">{falha}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{baralho ? 'Salvar' : 'Criar baralho'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
