export function Logo({ compacto = false }: { compacto?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" width={36} height={36} className="rounded-xl" />
      {!compacto && <span className="text-lg font-semibold tracking-tight text-roxo-900">StudyFlow</span>}
    </div>
  )
}
