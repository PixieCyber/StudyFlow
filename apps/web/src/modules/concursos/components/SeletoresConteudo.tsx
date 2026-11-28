import { Campo, Select } from '@/components/ui/Field'
import type { OpcoesConcurso } from '../hooks'

/** Seletor de disciplina agrupado por edital (a mesma matéria pode existir em editais diferentes). */
export function SeletorDisciplina({ opcoes, valor, aoMudar, rotulo = 'Disciplina', vazio = 'Sem disciplina' }: {
  opcoes: OpcoesConcurso
  valor: string
  aoMudar: (id: string) => void
  rotulo?: string
  vazio?: string
}) {
  return (
    <Campo rotulo={rotulo}>
      {(p) => (
        <Select {...p} value={valor} onChange={(e) => aoMudar(e.target.value)}>
          <option value="">{vazio}</option>
          {opcoes.editais.map((ed) => (
            <optgroup key={ed.id} label={ed.nome}>
              {opcoes.disciplinas
                .filter((d) => d.editalId === ed.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
      )}
    </Campo>
  )
}

/** Assuntos e subassuntos da disciplina escolhida. */
export function SeletorAssunto({ opcoes, disciplinaId, valor, aoMudar }: {
  opcoes: OpcoesConcurso
  disciplinaId: string
  valor: string
  aoMudar: (id: string) => void
}) {
  const assuntos = opcoes.topicos.filter((t) => t.disciplinaId === disciplinaId && !t.parentId)
  return (
    <Campo rotulo="Assunto" dica={disciplinaId ? undefined : 'Escolha a disciplina primeiro.'}>
      {(p) => (
        <Select {...p} value={valor} onChange={(e) => aoMudar(e.target.value)} disabled={!disciplinaId}>
          <option value="">Sem assunto</option>
          {assuntos.map((a) => [
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>,
            ...opcoes.topicos
              .filter((s) => s.parentId === a.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {'   '}↳ {s.nome}
                </option>
              )),
          ])}
        </Select>
      )}
    </Campo>
  )
}
