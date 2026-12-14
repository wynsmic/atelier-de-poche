import type { IconName } from '../components/ui'

/**
 * Identité visuelle des postes (présentation uniquement) : chaque poste a sa couleur
 * et son pictogramme, pour qu'on le reconnaisse d'un coup d'œil partout dans l'appli.
 */
const HUES = ['coral', 'sky', 'mint', 'sun', 'lilac', 'teal', 'rose', 'sand'] as const
export type Hue = (typeof HUES)[number]
export const hueAt = (index: number): Hue => HUES[((index % HUES.length) + HUES.length) % HUES.length]!

const ICONS: [RegExp, IconName][] = [
  [/per[cç]|viss/i, 'drill'],
  [/d[ée]coup|scie|coupe/i, 'saw'],
  [/pon[cç]|finition/i, 'sander'],
  [/mesur|pr[ée]cision|tra[cç]/i, 'ruler'],
  [/serr|fixation|maintien/i, 'clamp'],
  [/protect|aspir|s[ée]curit/i, 'shield'],
  [/compl[ée]ment|polyval|multi/i, 'toolbox'],
]
export const iconFor = (name: string): IconName => ICONS.find(([re]) => re.test(name))?.[1] ?? 'box'
