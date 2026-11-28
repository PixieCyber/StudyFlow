import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

const base =
  'w-full rounded-xl border border-lilas-200 bg-white px-3 text-sm text-roxo-900 placeholder:text-cinza-400 ' +
  'focus:border-roxo-500 focus:outline-none focus:ring-2 focus:ring-lilas-200 aria-[invalid=true]:border-rosa-400'

interface CampoProps {
  rotulo: string
  erro?: string
  dica?: string
  obrigatorio?: boolean
  children: (props: {
    id: string
    'aria-invalid': boolean
    'aria-required'?: boolean
    'aria-describedby'?: string
  }) => ReactNode
}

/** Rótulo + controle + mensagem de erro, ligados por id para leitores de tela. */
export function Campo({ rotulo, erro, dica, obrigatorio, children }: CampoProps) {
  const id = useId()
  const idAjuda = `${id}-ajuda`
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-roxo-900">
        {rotulo}
        {obrigatorio && (
          <span aria-hidden className="text-rosa-400">
            {' '}*
          </span>
        )}
      </label>
      {children({
        id,
        'aria-invalid': Boolean(erro),
        'aria-required': obrigatorio || undefined,
        'aria-describedby': erro || dica ? idAjuda : undefined,
      })}
      {(erro || dica) && (
        <p id={idAjuda} className={cn('text-xs', erro ? 'text-rosa-400' : 'text-cinza-500')}>
          {erro ?? dica}
        </p>
      )}
    </div>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(base, 'min-h-11', className)} {...rest} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} className={cn(base, 'py-2.5', className)} {...rest} />
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(base, 'min-h-11 pr-8', className)} {...rest} />
}
