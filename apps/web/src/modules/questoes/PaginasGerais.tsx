import { PageHeader } from '@/components/PageHeader'
import { CadernoErros } from '@/modules/erros/CadernoErros'
import { SeletorConcurso, useConcursoAtual } from '@/modules/concursos/components/SeletorConcurso'
import { PainelQuestoes } from './PainelQuestoes'

export function ErrosPage() {
  const atual = useConcursoAtual()
  const concurso = atual.concursos?.find((c) => c.id === atual.id)
  return (
    <div className="animate-entrada">
      <PageHeader titulo="Caderno de erros" descricao="Cada concurso tem o próprio caderno." />
      <SeletorConcurso {...atual} />
      {concurso && <CadernoErros key={concurso.id} concurso={concurso} />}
    </div>
  )
}

export function QuestoesPage() {
  const atual = useConcursoAtual()
  const concurso = atual.concursos?.find((c) => c.id === atual.id)
  return (
    <div className="animate-entrada">
      <PageHeader titulo="Questões" descricao="Questões resolvidas e desempenho por concurso." />
      <SeletorConcurso {...atual} />
      {concurso && <PainelQuestoes key={concurso.id} concurso={concurso} />}
    </div>
  )
}
