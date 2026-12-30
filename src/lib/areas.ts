import type { Goal, Item } from './types'

export const AREAS: [id: string, label: string][] = [
  ['growth', 'Persönlichkeit'], ['drive', 'Motivation'], ['sport', 'Sport & Fitness'], ['food', 'Ernährung'], ['health', 'Gesundheit'],
  ['career', 'Bildung & Karriere'], ['fun', 'Hobbys & Freizeit'], ['order', 'Organisation'], ['money', 'Finanzen'], ['people', 'Freunde & Familie'],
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
