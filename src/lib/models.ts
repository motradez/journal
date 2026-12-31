import type { Goal } from './types'

/** Die 3D-Modelle fürs Vision Board (models/goals.py) und die Wörter, an denen sie ein Ziel erkennen. Der erste Treffer gilt. */
export const MODELS: [id: string, label: string, words: RegExp][] = [
  ['santos', 'Uhr', /\buhr\b|cartier|santos/i],
  ['waage', 'Waage', /\d\s*kg\b|gewicht|\bwiegen/i],
  ['hantel', 'Hantel', /\bgym\b|training|fitness|\bsport/i],
  ['dollar', 'Geldbündel', /payout|auszahlung/i],
  ['pnl', 'Kerzenchart', /\bpnl\b|trading|\btrade/i],
  ['auszeit', 'Trading-Platz mit Doktorhut', /auszeit|studium/i],
  ['urlaub', 'Urlaubskoffer', /urlaub|\breise|weltreise|verreisen/i],
  ['baum', 'Geldbaum', /invest|aktie|\betfs?\b|depot/i],
  ['tiktok', 'TikTok', /tiktok|follower/i],
  ['claude', 'Claude', /claude|\bai\b|\bki\b/i],
  ['buecher', 'Bücherstapel', /buch|bücher|\blesen\b/i],
  ['zimmer', 'Zimmer mit Schreibtisch', /founder|zimmer|wohnung/i],
  ['wuerfel', 'Zauberwürfel', /skill|fähigkeit|\blernen\b/i],
]

const files = import.meta.glob<string>('../assets/models/*.webp', { eager: true, query: '?url', import: 'default' })

export const guess = (title: string) => MODELS.find(([, , words]) => words.test(title))?.[0]

/** Selbst gewählt, sonst aus dem Titel erkannt. '' heißt bewusst ohne Modell. */
export const modelOf = (g: Pick<Goal, 'title' | 'model'>) => {
  const id = g.model ?? guess(g.title)
  return id ? files[`../assets/models/${id}.webp`] : undefined
}
