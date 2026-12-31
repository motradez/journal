import { useState } from 'react'
import { Slide } from '../ui/motion'
import { Segmented } from '../ui/ui'
import { tr } from '../lib/lang'
import { Finance } from './Finance'
import { Trading } from './Trading'

type View = 'trading' | 'finance'
const KEY = 'journal:money'

/** Der Bereich „$“: Trading und Finanzen unter einem Dach. */
export function Money() {
  const [view, setView] = useState<View>(() => (sessionStorage.getItem(KEY) === 'finance' ? 'finance' : 'trading'))
  const pick = (v: View) => { sessionStorage.setItem(KEY, v); setView(v); scrollTo(0, 0) }
  return (
    <>
      <div className="top"><Segmented label={tr('Ansicht')} value={view} onChange={pick} options={[['trading', 'Trading'], ['finance', tr('Finanzen')]]} /></div>
      <Slide k={view === 'trading' ? 0 : 1}>{view === 'trading' ? <Trading /> : <Finance />}</Slide>
    </>
  )
}
