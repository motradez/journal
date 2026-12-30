import { useState } from 'react'
import { useRec } from '../lib/data'
import { addDays, fmtDay, fmtShort, today, weekOf, weekStart } from '../lib/dates'
import { Num, Slide } from '../ui/motion'
import { Area, Card, Line, Stepper, Tick } from '../ui/ui'
import { Goals } from './Goals'
import { Mood, Numbered, Spread, Text, useWide } from './pages'

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const CHECK = ['Motivation', 'Zeitmanagement', 'Produktivität', 'Disziplin', 'Selbstreflexion', 'Wohlbefinden', 'Schlaf', 'Ernährung', 'Sport', 'Erholung']
type Scores = Record<string, number>
const NONE: Scores = {}
const NO_DAYS: number[] = []

export function WeekPage({ onOpen }: { onOpen: (d: string) => void }) {
  const [week, setWeek] = useState(() => weekOf(today()))
  const wide = useWide()
  const start = weekStart(week)
  const id = (f: string) => `week/${week}/${f}`
  const go = (n: number) => setWeek(weekOf(addDays(start, n * 7)))
  const now = weekOf(today())
  const days = <Card title="Wochenübersicht" className="agenda"><ul>{DAYS.map((l, i) => <DayLine key={l} label={l} date={addDays(start, i)} onOpen={onOpen} />)}</ul></Card>
  const aims = <><Goals only={{ level: 'week', period: week }} /><Challenge week={week} /></>
  const wins = <Numbered id={id('wins')} title="Erfolge" hint="Was lief richtig gut?" />
  const fails = <Numbered id={id('fails')} title="Rückschläge" hint="Was lief nicht gut?" />
  return (
    <>
      <Stepper title={`KW ${+week.slice(6)}`} sub={`${fmtShort(start)} – ${fmtShort(addDays(start, 6))}`} onPrev={() => go(-1)} onNext={() => go(1)} onReset={week === now ? undefined : () => setWeek(now)} />
      <Slide k={week}>
        <Spread name="week"
          plan={wide ? <div className="pair"><div>{days}</div><div>{aims}</div></div> : <>{days}{aims}</>}
          review={<>
            {wide ? <div className="pair"><div>{wins}</div><div>{fails}</div></div> : <>{wins}{fails}</>}
            <Text id={id('thanks')} title="Dankbarkeit" hint="Was weißt du diese Woche zu schätzen?" />
            <Check key={week} week={week} last={weekOf(addDays(start, -7))} />
            <Card title="Wie war deine Woche?"><ChallengeDone week={week} /><Mood id={id('mood')} label="Woche bewerten" /></Card>
          </>} />
      </Slide>
    </>
  )
}

function DayLine({ label, date, onOpen }: { label: string; date: string; onOpen: (d: string) => void }) {
  const [plan, set] = useRec(`day/${date}/plan`, '')
  return (
    <li className={date === today() ? 'is-today' : ''}>
      <button aria-label={`${fmtDay(date)} öffnen`} onClick={() => onOpen(date)}>{label}<b>{+date.slice(8)}</b></button>
      <Line aria-label={`Was steht am ${fmtDay(date)} an?`} placeholder="Was steht an?" value={plan} onChange={set} />
    </li>
  )
}

function Challenge({ week }: { week: string }) {
  const [text, setText] = useRec(`week/${week}/challenge`, '')
  const [days, setDays] = useRec<number[]>(`week/${week}/challengeDays`, NO_DAYS)
  return (
    <Card title="Wochenchallenge">
      <Area aria-label="Wochenchallenge" placeholder="Womit forderst du dich heraus?" rows={2} value={text} onChange={setText} />
      <div className="h-week challenge">{DAYS.map((l, i) => <div key={l}><span aria-hidden>{l}</span><Tick on={days.includes(i)} label={`Challenge am ${l}`} onClick={() => setDays(days.includes(i) ? days.filter((d) => d !== i) : [...days, i])} /></div>)}</div>
    </Card>
  )
}

function ChallengeDone({ week }: { week: string }) {
  const [text] = useRec(`week/${week}/challenge`, '')
  const [done, set] = useRec(`week/${week}/challengeDone`, false)
  return <div className="challenge-done"><Tick on={done} label="Wochenchallenge geschafft" onClick={() => set(!done)} /><span>Challenge geschafft{text.trim() && <small>{text}</small>}</span></div>
}

/** Zehn Bereiche von 1 bis 10, mit Unterschied zur Vorwoche. */
function Check({ week, last }: { week: string; last: string }) {
  const [now, set] = useRec<Scores>(`week/${week}/check`, NONE)
  const [before] = useRec<Scores>(`week/${last}/check`, NONE)
  const all = CHECK.map((c) => now[c]).filter(Boolean)
  const mean = all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1).replace('.', ',') : ''
  return (
    <Card title="Wochencheck" className="check" action={mean && <span className="muted">Schnitt <Num>{mean}</Num></span>}>
      <ul>{CHECK.map((c) => {
        const v = now[c] ?? 0, diff = v && before[c] ? v - before[c] : null
        return (
          <li key={c}>
            <p><span>{c}</span>{diff !== null && <em className={diff > 0 ? 'gain' : diff < 0 ? 'loss' : 'muted'} aria-label={`${diff} zur Vorwoche`}>{diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '±0'}</em>}</p>
            <div role="group" aria-label={c}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} className={n <= v ? 'on' : ''} aria-pressed={n === v} aria-label={`${c}: ${n} von 10`} onClick={() => set({ ...now, [c]: n === v ? 0 : n })}>{n}</button>)}</div>
          </li>
        )
      })}</ul>
      <p className="note">1 ist sehr schlecht, 10 ist hervorragend. Daneben steht der Unterschied zur Vorwoche.</p>
    </Card>
  )
}
