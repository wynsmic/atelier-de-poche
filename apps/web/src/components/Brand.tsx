/** Logo : une poche de tablier d'où dépassent un crayon de menuisier et un mètre pliant. Famille « de Poche ». */
export function Logo({ size = 36 }: { size?: number }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" className="logo" />
}

export function Wordmark({ sub }: { sub?: string }) {
  return (
    <span className="wordmark">
      <span>
        L’Atelier <em>de</em> Poche
      </span>
      {sub && <small>{sub}</small>}
    </span>
  )
}
