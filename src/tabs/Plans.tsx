import { useState } from 'react'
import { Slide } from '../ui/motion'
import { Segmented } from '../ui/ui'
import { Goals } from './Goals'
import { HabitsView } from './Habits'

type View = 'goals' | 'habits'
const VIEWS: [View, string][] = [['goals', 'Ziele'], ['habits', 'Habits']]

/** Eigener Reiter für alles, was länger läuft als ein Tag. */
export function Plans() {
  const [view, setView] = useState<View>('goals')
  return (
    <>
      <div className="top"><Segmented label="Ansicht" value={view} onChange={setView} options={VIEWS} /></div>
      <Slide k={VIEWS.findIndex(([v]) => v === view)}>{view === 'goals' ? <Goals /> : <HabitsView />}</Slide>
    </>
  )
}
