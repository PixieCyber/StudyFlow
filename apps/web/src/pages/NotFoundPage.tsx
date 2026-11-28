import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'

export function NotFoundPage() {
  return (
    <div className="animate-entrada">
      <PageHeader titulo="Página não encontrada" descricao="O endereço não existe no StudyFlow." />
      <Link to="/" className="text-sm font-medium text-roxo-600 underline">
        Voltar ao início
      </Link>
    </div>
  )
}
