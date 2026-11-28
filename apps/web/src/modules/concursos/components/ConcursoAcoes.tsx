import { Archive, ArchiveRestore, Copy, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { RowMenu } from '@/components/ui/RowMenu'
import { db } from '@/database'
import type { RegistroLocal } from '@/database/types'
import { removerArvore, repositorios } from '@/repositories'
import { duplicarConcurso } from '@/services/estrutura'
import { ConcursoFormDialog } from './ConcursoFormDialog'

interface Props {
  concurso: RegistroLocal<'concurso'>
  /** Para onde ir depois de excluir (na página de detalhe, volta para a lista). */
  aoExcluir?: () => void
}

export function ConcursoAcoes({ concurso, aoExcluir }: Props) {
  const navigate = useNavigate()
  const [editando, setEditando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [duplicando, setDuplicando] = useState(false)

  return (
    <>
      <RowMenu
        rotulo={`Ações do concurso ${concurso.nome}`}
        acoes={[
          { rotulo: 'Editar', icone: Pencil, aoClicar: () => setEditando(true) },
          { rotulo: 'Duplicar', icone: Copy, aoClicar: () => setDuplicando(true) },
          concurso.arquivado
            ? {
                rotulo: 'Desarquivar',
                icone: ArchiveRestore,
                aoClicar: () => void repositorios.concurso.atualizar(concurso.id, { arquivado: false }),
              }
            : {
                rotulo: 'Arquivar',
                icone: Archive,
                aoClicar: () => void repositorios.concurso.atualizar(concurso.id, { arquivado: true }),
              },
          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo(true) },
        ]}
      />
      <ConcursoFormDialog aberto={editando} aoFechar={() => setEditando(false)} concurso={concurso} />
      <ConfirmDialog
        aberto={duplicando}
        titulo="Duplicar concurso"
        mensagem={`Será criada uma cópia de "${concurso.nome}" com todos os editais, disciplinas e assuntos, com o progresso zerado. Erros, questões e flashcards não são copiados.`}
        rotuloConfirmar="Duplicar"
        aoConfirmar={async () => {
          const id = await duplicarConcurso(db, concurso.id)
          navigate(`/concursos/${id}`)
        }}
        aoFechar={() => setDuplicando(false)}
      />
      <ConfirmDialog
        aberto={excluindo}
        titulo="Excluir concurso"
        mensagem={`"${concurso.nome}" será excluído junto com seus editais, disciplinas, assuntos, cronogramas, erros, questões e flashcards. Se quiser só tirar da lista, use "Arquivar".`}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={async () => {
          await removerArvore('concurso', concurso.id)
          aoExcluir?.()
        }}
        aoFechar={() => setExcluindo(false)}
      />
    </>
  )
}
