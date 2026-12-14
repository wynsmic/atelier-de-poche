/** Petite gerbe de confettis aux couleurs de l'atelier (désactivée si l'utilisateur réduit les animations). */
export function celebrate() {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = ['#E5552D', '#FFC94A', '#4F8CF7', '#3FB984', '#B48AF0']
  const root = document.createElement('div')
  root.className = 'confetti'
  for (let i = 0; i < 46; i++) {
    const piece = document.createElement('i')
    const angle = (Math.random() * Math.PI) / 1.2 + Math.PI * 1.08
    const dist = 140 + Math.random() * 260
    piece.style.setProperty('--x', `${Math.cos(angle) * dist}px`)
    piece.style.setProperty('--y', `${Math.sin(angle) * dist}px`)
    piece.style.setProperty('--r', `${Math.random() * 720 - 360}deg`)
    piece.style.background = colors[i % colors.length]!
    piece.style.animationDelay = `${Math.random() * 80}ms`
    root.appendChild(piece)
  }
  document.body.appendChild(root)
  setTimeout(() => root.remove(), 1400)
}
