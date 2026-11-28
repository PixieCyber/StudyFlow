import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { IDIOMAS_PADRAO } from '@/services/idiomas'

export function IdiomaFormDialog({ aberto, aoFechar, idioma, aoCriar }: {
  aberto: boolean
  aoFechar: () => void
  idioma?: RegistroLocal<'idioma'>
  aoCriar?: (id: string) => void
}) {
  const [preset, setPreset] = useState('')
  const [nome, setNome] = useState('')
  const [codigo, setCodigo] = useState('')
  const [meta, setMeta] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    setPreset(idioma ? (IDIOMAS_PADRAO.find((p) => p.codigo === idioma.codigo)?.codigo ?? '') : '')
    setNome(idioma?.nome ?? '')
    setCodigo(idioma?.codigo ?? '')
    setMeta(idioma?.metaSemanalMinutos !== undefined ? String(idioma.metaSemanalMinutos) : '')
  }, [aberto, idioma])

  const escolherPreset = (c: string) => {
    setPreset(c)
    const p = IDIOMAS_PADRAO.find((x) => x.codigo === c)
    if (p) { setNome(p.nome); setCodigo(p.codigo) }
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const m = meta.trim() === '' ? undefined : Number(meta)
    if (!nome.trim()) return setErro('Informe o nome do idioma.')
    if (!codigo.trim()) return setErro('Informe o código do idioma (ex.: en, es, zh).')
    if (m !== undefined && (!Number.isInteger(m) || m < 0 || m > 10080)) return setErro('A meta semanal deve ser um número inteiro de minutos.')
    setOcupado(true)
    try {
      const dados = {
        nome: nome.trim(),
        codigo: codigo.trim(),
        personalizado: !IDIOMAS_PADRAO.some((p) => p.codigo === codigo.trim() && p.nome === nome.trim()),
        metaSemanalMinutos: m,
      }
      if (idioma) await repositorios.idioma.atualizar(idioma.id, dados)
      else aoCriar?.((await repositorios.idioma.criar(dados)).id)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={idioma ? 'Editar idioma' : 'Novo idioma'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <Campo rotulo="Escolher da lista">
          {(p) => (
            <Select {...p} value={preset} onChange={(e) => escolherPreset(e.target.value)}>
              <option value="">Outro idioma (digitar)</option>
              {IDIOMAS_PADRAO.map((i) => <option key={i.codigo} value={i.codigo}>{i.nome}</option>)}
            </Select>
          )}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome" obrigatorio>{(p) => <Input {...p} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} />}</Campo>
          <Campo rotulo="Código" obrigatorio dica="Usado para a voz de pronúncia. Mandarim: zh.">{(p) => <Input {...p} value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={12} />}</Campo>
        </div>
        <Campo rotulo="Meta semanal (minutos)" dica="Opcional. O tempo vem das sessões do Pomodoro ligadas a este idioma.">{(p) => <Input {...p} inputMode="numeric" value={meta} onChange={(e) => setMeta(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{idioma ? 'Salvar' : 'Adicionar idioma'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
