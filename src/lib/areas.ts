import type { Goal, Item } from './types'
import { tr } from './lang'

export const AREAS: [id: string, label: string][] = [
  ['growth', tr('Persönlichkeit')], ['drive', tr('Motivation')], ['sport', tr('Sport & Fitness')], ['food', tr('Ernährung')], ['health', tr('Gesundheit')],
  ['career', tr('Bildung & Karriere')], ['fun', tr('Hobbys & Freizeit')], ['order', tr('Organisation')], ['money', tr('Finanzen')], ['people', tr('Freunde & Familie')],
]
export const areaName = (id: string) => AREAS.find(([a]) => a === id)?.[1] ?? ''

/** Eigener Lebensbereich, sonst der des Ziels, auf das es einzahlt. */
export function areaOf(g: Goal, goals: Item<Goal>[]): string {
  let cur: Goal | undefined = g
  for (let i = 0; cur && i < 4; i++) {
    if (cur.area) return cur.area
    const up: string | null = cur.parent
    cur = up ? goals.find((x) => x.id === up)?.data : undefined
  }
  return ''
}
