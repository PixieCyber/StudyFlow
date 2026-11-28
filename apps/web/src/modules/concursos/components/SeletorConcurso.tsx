import { Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Field'
import { lerPreferencia, salvarPreferencia } from '@/utils/storage'
import { useConcursos } from '../hooks'

const CHAVE = 'studyflow:concurso-atual'

/** Concurso escolhido nas páginas gerais (Erros, Questões). Lembra a última escolha neste aparelho. */
export function useConcursoAtual() {
  const concursos = useConcursos()
  const [id, setId] = useState<string | null>(() => lerPreferencia(CHAVE))
  const ativos = (concursos ?? []).filter((c) => !c.arquivado)
  useEffect(() => {
    if (!concursos) return
    if (!id || !concursos.some((c) => c.id === id)) setId(ativos[0]?.id ?? concursos[0]?.id ?? null)
  }, [concursos, id, ativos])
  const escolher = (novo: string) => {
    setId(novo)
    salvarPreferencia(CHAVE, novo)
  }
  return { concursos, id, escolher }
}

export function SeletorConcurso({ concursos, id, escolher }: ReturnType<typeof useConcursoAtual>) {
  if (!concursos) return null
  if (!concursos.length) {
    return (
      <EmptyState
        icone={Target}
        titulo="Cadastre um concurso primeiro"
        texto="Erros e questões ficam separados por concurso."
        acao={<Link to="/concursos" className="font-medium text-roxo-600 underline">Ir para Concursos</Link>}
      />
    )
  }
  const ativos = concursos.filter((c) => !c.arquivado)
  const arquivados = concursos.filter((c) => c.arquivado)
  return (
    <label className="mb-5 flex flex-col gap-1.5 sm:max-w-sm">
      <span className="text-sm font-medium text-roxo-900">Concurso</span>
      <Select value={id ?? ''} onChange={(e) => escolher(e.target.value)}>
        {ativos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        {arquivados.length > 0 && (
          <optgroup label="Arquivados">
            {arquivados.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </optgroup>
        )}
      </Select>
    </label>
  )
}
