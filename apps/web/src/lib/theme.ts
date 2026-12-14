import { useEffect } from 'react'
import { useStored } from './useStored'

export type ThemeMode = 'light' | 'dark' | 'auto'

const NEXT: Record<ThemeMode, ThemeMode> = { light: 'dark', dark: 'auto', auto: 'light' }
export const THEME_LABEL: Record<ThemeMode, string> = { light: 'Thème clair', dark: 'Thème sombre', auto: 'Thème du système' }

/** Clair par défaut ; sombre ou automatique sur demande. Appliqué via data-theme sur <html>. */
export function useTheme() {
  const [mode, setMode] = useStored<ThemeMode>('adp.theme', 'light')
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = mode === 'dark' || (mode === 'auto' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [mode])
  return { mode, cycle: () => setMode(NEXT[mode]) }
}
