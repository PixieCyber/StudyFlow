import { useLayoutEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Campo, Input, Select, Textarea } from '@/components/ui/Field'
import type { RegistroLocal } from '@/database/types'
import { deCampoDataHora, paraCampoDataHora } from '@/modules/faculdade/hooks'
import { repositorios } from '@/repositories'
import { escreverRecorrencia, lerRecorrencia, rotuloCategoriaEvento, type Frequencia } from '@/services/calendario'

const LEMBRETES = [['', 'Sem lembrete'], ['0', 'Na hora'], ['10', '10 minutos antes'], ['30', '30 minutos antes'], ['60', '1 hora antes'], ['1440', '1 dia antes']] as const
const REPETE: Array<[Frequencia | '', string]> = [['', 'Não repete'], ['DAILY', 'Todo dia'], ['WEEKLY', 'Toda semana'], ['MONTHLY', 'Todo mês'], ['YEARLY', 'Todo ano']]

/** Cria ou edita um evento próprio. `diaInicial` (yyyy-MM-dd) pré-preenche a data ao criar. */
export function EventoFormDialog({ aberto, aoFechar, evento, diaInicial }: {
  aberto: boolean
  aoFechar: () => void
  evento?: RegistroLocal<'evento'>
  diaInicial?: string
}) {
  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState('pessoal')
  const [diaInteiro, setDiaInteiro] = useState(false)
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [repete, setRepete] = useState<Frequencia | ''>('')
  const [ate, setAte] = useState('')
  const [lembrete, setLembrete] = useState('')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useLayoutEffect(() => {
    if (!aberto) return
    setErro(null)
    const rec = lerRecorrencia(evento?.recorrencia)
    setTitulo(evento?.titulo ?? '')
    setCategoria(evento?.categoria ?? 'pessoal')
    setDiaInteiro(evento?.diaInteiro ?? false)
    const ini = evento ? paraCampoDataHora(evento.inicio) : `${diaInicial ?? ''}T09:00`
    setInicio(evento || diaInicial ? ini : '')
    setFim(paraCampoDataHora(evento?.fim))
    setRepete(rec?.freq ?? '')
    setAte(rec?.ate ?? '')
    setLembrete(evento?.lembreteMinutosAntes !== undefined ? String(evento.lembreteMinutosAntes) : '')
    setObs(evento?.observacoes ?? '')
  }, [aberto, evento, diaInicial])

  const dia = inicio.slice(0, 10)
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return setErro('Informe o título.')
    if (!dia) return setErro('Informe a data.')
    const inicioISO = deCampoDataHora(diaInteiro ? `${dia}T00:00` : inicio)!
    const fimISO = !diaInteiro && fim ? deCampoDataHora(fim) : undefined
    if (fimISO && fimISO < inicioISO) return setErro('O fim não pode ser antes do início.')
    if (repete && ate && ate < dia) return setErro('"Repetir até" não pode ser antes da data do evento.')
    setOcupado(true)
    try {
      const dados = {
        titulo: titulo.trim(),
        categoria: categoria as RegistroLocal<'evento'>['categoria'],
        diaInteiro,
        inicio: inicioISO,
        fim: fimISO,
        recorrencia: escreverRecorrencia(repete ? { freq: repete, ate: ate || undefined } : null),
        lembreteMinutosAntes: !diaInteiro && lembrete !== '' ? Number(lembrete) : undefined,
        observacoes: obs.trim() || undefined,
      }
      if (evento) await repositorios.evento.atualizar(evento.id, dados)
      else await repositorios.evento.criar(dados)
      aoFechar()
    } catch {
      setErro('Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog aberto={aberto} aoFechar={aoFechar} titulo={evento ? 'Editar evento' : 'Novo evento'}>
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <Campo rotulo="Título" obrigatorio>{(p) => <Input {...p} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} autoFocus />}</Campo>
        <Campo rotulo="Categoria">{(p) => <Select {...p} value={categoria} onChange={(e) => setCategoria(e.target.value)}>{Object.entries(rotuloCategoriaEvento).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Select>}</Campo>
        <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900"><input type="checkbox" className="size-4 accent-roxo-600" checked={diaInteiro} onChange={(e) => setDiaInteiro(e.target.checked)} /> Dia inteiro</label>
        <div className="grid gap-4 sm:grid-cols-2">
          {diaInteiro ? (
            <Campo rotulo="Data" obrigatorio>{(p) => <Input {...p} type="date" value={dia} onChange={(e) => setInicio(e.target.value ? `${e.target.value}T00:00` : '')} />}</Campo>
          ) : (
            <>
              <Campo rotulo="Início" obrigatorio>{(p) => <Input {...p} type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} />}</Campo>
              <Campo rotulo="Fim">{(p) => <Input {...p} type="datetime-local" value={fim} onChange={(e) => setFim(e.target.value)} />}</Campo>
            </>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Repetição">{(p) => <Select {...p} value={repete} onChange={(e) => setRepete(e.target.value as Frequencia | '')}>{REPETE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Select>}</Campo>
          {repete && <Campo rotulo="Repetir até" dica="Em branco: sem fim.">{(p) => <Input {...p} type="date" value={ate} onChange={(e) => setAte(e.target.value)} />}</Campo>}
        </div>
        {!diaInteiro && (
          <Campo rotulo="Lembrete" dica="Avisa só enquanto o StudyFlow estiver aberto.">{(p) => <Select {...p} value={lembrete} onChange={(e) => setLembrete(e.target.value)}>{LEMBRETES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Select>}</Campo>
        )}
        <Campo rotulo="Observações">{(p) => <Textarea {...p} value={obs} onChange={(e) => setObs(e.target.value)} />}</Campo>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="submit" disabled={ocupado}>{evento ? 'Salvar' : 'Criar evento'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
