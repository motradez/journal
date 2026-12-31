import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { endFriendship, problem, type Friend } from '../lib/community'
import { only, pointsOf, ranked, SHARES, sumOf, worth, type Points, type Share, type Stats } from '../lib/compare'
import { fmtShort, fmtWeek, weekday, weekStart } from '../lib/dates'
import { loadFaces } from '../lib/feed'
import { tr } from '../lib/lang'
import { signed } from '../lib/num'
import { Crown } from '../ui/icons'
import { Num, SPRING } from '../ui/motion'
import { Card, Segmented, Sheet } from '../ui/ui'
import { Pic } from './Feed'

export const NAMES: Record<Share, string> = { goals: tr('Ziele'), habits: tr('Gewohnheiten'), journal: 'Journal', food: tr('Ernährung'), trading: 'Trading' }
const days = (n: number) => (n === 1 ? tr('1 Tag') : tr('{0} Tage', n))
const pts = (n: number) => (n === 1 ? tr('1 Punkt') : tr('{0} Punkte', n))

/** Alle, die mitmachen, man selbst zuerst. `stats` sind die Zahlen, wie Freunde sie sehen. */
export type Player = { user_id: string; name: string; me: boolean; stats: Record<string, Stats> }
export const players = (me: string, name: string, mine: Record<string, Stats>, share: Share[], friends: Friend[]): Player[] => [
  { user_id: me, name, me: true, stats: Object.fromEntries(Object.entries(mine).map(([p, s]) => [p, only(s, share)])) },
  ...friends.map((f) => ({ user_id: f.user_id, name: f.name, me: false, stats: f.stats })),
]
const called = (p: Player) => (p.me ? tr('Du') : p.name)

export function Compete({ all, weeks, month, now, mine, share, onOpen, children }: { all: Player[]; weeks: string[]; month: string; now: string; mine: Record<string, Stats>; share: Share[]; onOpen: (user: string, period: string) => void; children: ReactNode }) {
  useEffect(() => { void loadFaces().catch(() => {}) }, [all.length])
  return (
    <>
      <div className="stepper"><div><h1>Compete</h1><p>{fmtWeek(weeks[0])}</p></div></div>
      <div className="cols">
        <div>
          <Race all={all} week={weeks[0]} now={now} share={share} onOpen={(u) => onOpen(u, weeks[0])} />
          <Board all={all} week={weeks[0]} month={month} mine={mine} share={share} onOpen={onOpen} />
        </div>
        <div>
          {all.length > 1 && <Hall all={all} weeks={weeks.slice(1)} />}
          {children}
        </div>
      </div>
    </>
  )
}

function Race({ all, week, now, share, onOpen }: { all: Player[]; week: string; now: string; share: Share[]; onOpen: (user: string) => void }) {
  const [page, setPage] = useState(0)
  const [more, setMore] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const run = ranked(all.map((p) => { const parts = pointsOf(p.stats[week], weekday(now) + 1); return { ...p, parts, value: sumOf(parts) } }))
  const rest = 6 - weekday(now)
  const hidden = (['goals', 'habits', 'journal', 'food'] as const).filter((k) => !share.includes(k))
  const go = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const rows = more ? run : run.filter((p, i) => i < 3 || p.me) // so hoch wie das Podium, sonst klafft dort eine Lücke
  return (
    <Card title="Weekly Race" action={<span className="muted">{rest ? tr('noch {0}', days(rest)) : tr('endet heute')}</span>}>
      <div className="race" ref={strip} onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        <ol className={`podium ${more ? 'high' : ''}`} aria-label={tr('Podium')}>
          {[1, 0, 2].map((i) => {
            const p = run[i]
            if (!p) return <li key={i} aria-hidden="true" />
            return (
              <motion.li key={i} initial={{ y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...SPRING, duration: 0.6, delay: (2 - i) * 0.09 }}>
                <button disabled={p.me} onClick={() => onOpen(p.user_id)}>
                  <span className="pod-face">{p.rank === 1 && p.value > 0 && <Crown />}<Pic who={p} /></span>
                  <span className={`pod p${p.rank}`}><b>{p.rank}</b><span>{called(p)}</span><small><b><Num>{String(p.value)}</Num></b> {p.value === 1 ? tr('Punkt') : tr('Punkte')}</small></span>
                </button>
              </motion.li>
            )
          })}
        </ol>
        <ol className="racers" aria-label={tr('Tabelle')}>
          {rows.map((p) => (
            <li key={p.user_id}><button disabled={p.me} onClick={() => onOpen(p.user_id)}>
              <span className="pod-face">{p.rank === 1 && p.value > 0 && <Crown />}<Pic who={p} /></span>
              <span><span className="racer"><b>{called(p)}</b><span><b>{p.value}</b>/100</span></span>
                <span className="bar accent" aria-hidden="true"><span style={{ transform: `scaleX(${p.value / 100})` }} /></span>
                <small>{breakdown(p.parts)}</small></span>
            </button></li>
          ))}
          {run.length > rows.length && <li><button className="link" onClick={() => setMore(true)}>{tr('Alle anzeigen')}</button></li>}
        </ol>
      </div>
      <div className="dots">{[tr('Podium anzeigen'), tr('Tabelle anzeigen')].map((l, i) => <button key={l} aria-label={l} aria-pressed={page === i} onClick={() => go(i)} />)}</div>
      <p className="note">{tr('Ziele, Gewohnheiten, Journal und Ernährung bringen je bis zu 25 Punkte. Montag geht es wieder bei 0 los.')}{hidden.length > 0 && ' ' + tr('Nicht geteilt und deshalb ohne Punkte: {0}.', hidden.map((k) => NAMES[k]).join(', '))}</p>
    </Card>
  )
}
const breakdown = (p: Points) => [`${NAMES.goals} ${p.goals}`, `Habits ${p.habits}`, `Journal ${p.journal}`, `${NAMES.food} ${p.food}`].join(' · ')

/** Sieger der letzten Wochen. Eine Woche zählt erst, wenn mindestens zwei Punkte geholt haben. */
function Hall({ all, weeks }: { all: Player[]; weeks: string[] }) {
  const past = weeks.flatMap((week) => {
    const run = ranked(all.map((p) => ({ ...p, value: sumOf(pointsOf(p.stats[week], 7)) }))).filter((p) => p.value > 0)
    return run.length > 1 ? [{ week, points: run[0].value, best: run.filter((p) => p.rank === 1) }] : []
  })
  const wins = all.map((p) => ({ p, n: past.filter((w) => w.best.some((b) => b.user_id === p.user_id)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
  return (
    <Card title="Hall of Fame">
      {!past.length && <p className="empty">{tr('Hier steht nach jeder gemeinsamen Woche, wer gewonnen hat.')}</p>}
      {wins.length > 0 && <ul className="wins-by">{wins.map(({ p, n }) => <li key={p.user_id} className={n === wins[0].n ? 'top1' : ''}>{n === wins[0].n && <Crown />}<b>{called(p)}</b> {n}×</li>)}</ul>}
      <ul className="hall">{past.map((w) => (
        <li key={w.week}><span className="muted">{fmtShort(weekStart(w.week))}</span><span className="faces">{w.best.slice(0, 3).map((p) => <Pic key={p.user_id} who={p} />)}</span><b>{w.best.map(called).join(' & ')}</b><span className="muted">{pts(w.points)}</span></li>
      ))}</ul>
    </Card>
  )
}

const text = (k: Share, v: number) => (k === 'trading' ? signed(v) : k === 'journal' || k === 'food' ? days(v) : Math.round(v * 100) + tr(' %'))

function Board({ all, week, month, mine, share, onOpen }: { all: Player[]; week: string; month: string; mine: Record<string, Stats>; share: Share[]; onOpen: (user: string, period: string) => void }) {
  const [span, setSpan] = useState<'week' | 'month'>('week')
  const [k, setK] = useState<Share>('habits')
  const period = span === 'week' ? week : month
  // Die eigenen Zahlen sieht man selbst auch dann, wenn sie nicht geteilt sind.
  const list = all.map((p) => { const s = p.me ? mine[period] : p.stats[period]; return { ...p, secret: !!s && !(k in s), v: s ? worth(s, k) : null } })
  const run = ranked(list.filter((p) => p.v !== null).map((p) => ({ ...p, value: p.v! })))
  const none = list.filter((p) => p.v === null)
  const i = run.findIndex((p) => p.me), me = run[i]
  const ahead = me && run.filter((p) => p.value > me.value).at(-1)
  const gap = ahead && ahead.value - me.value
  const row = (p: Player, rank: string, value: string, tone = '') => {
    const inner = <><i>{rank}</i><Pic who={p} /><span>{called(p)}</span><b className={tone}>{value}</b></>
    return <li key={p.user_id} className={p.me ? 'me' : ''}>{p.me ? <div>{inner}</div> : <button onClick={() => onOpen(p.user_id, period)}>{inner}</button>}</li>
  }
  return (
    <Card title="Leaderboard" className="board" action={<Segmented label={tr('Zeitraum')} value={span} onChange={setSpan} options={[['week', tr('Woche')], ['month', tr('Monat')]]} />}>
      <div className="metrics" role="group" aria-label={tr('Kategorie')}>
        {(['habits', 'goals', 'journal', 'food', 'trading'] as const).map((x) => <button key={x} className="chip" aria-pressed={x === k} onClick={() => setK(x)}>{x === 'habits' ? 'Habits' : NAMES[x]}</button>)}
      </div>
      <ol className="board-list">
        {run.map((p) => row(p, String(p.rank), text(k, p.value), k === 'trading' && p.value ? (p.value > 0 ? 'gain' : 'loss') : ''))}
        {none.map((p) => row(p, '–', p.secret ? tr('Privat') : '–', 'none'))}
      </ol>
      {ahead && <p className="note">{tr('Dir fehlen {0} auf {1} für Platz {2}.', k === 'goals' || k === 'habits' ? Math.max(1, Math.round(gap! * 100)) + tr(' %') : k === 'trading' ? signed(gap!).replace('+', '') : days(gap!), ahead.name, ahead.rank)}</p>}
      {!share.includes(k) && <p className="note">{tr('Deins sieht niemand')}.</p>}
    </Card>
  )
}

const show = (k: Share, s?: Stats): string => {
  if (!s) return '–'
  if (!(k in s)) return tr('Privat')
  const v = s[k]
  if (v == null) return '–'
  if (typeof v === 'number') return signed(v)
  return k === 'journal' || k === 'food' ? `${v[0]}/${v[1]}` : Math.round((v[0] / v[1]) * 100) + tr(' %')
}

export function Versus({ me, mine, theirs, share, friend, when, onClose, onEnded }: { me: string; mine: Stats; theirs?: Stats; share: Share[]; friend: Friend; when: string; onClose: () => void; onEnded: () => void }) {
  const [sure, setSure] = useState(false)
  const [err, setErr] = useState('')
  const end = async () => {
    if (!sure) return setSure(true)
    try { await endFriendship(me, friend.user_id); onEnded() } catch (e) { setErr(problem(e)) }
  }
  return (
    <Sheet title={tr('Du und {0}', friend.name)} onClose={onClose}>
      <p className="muted">{when}</p>
      <table className="versus">
        <thead><tr><td /><th scope="col">{tr('Du')}</th><th scope="col">{friend.name}</th></tr></thead>
        <tbody>{SHARES.map((k) => {
          const a = worth(mine, k), b = theirs ? worth(theirs, k) : null, both = a !== null && b !== null
          return (
            <tr key={k}>
              <th scope="row">{NAMES[k]}{!share.includes(k) && <span>{tr('Deins sieht niemand')}</span>}</th>
              <td className={both && a > b ? 'ahead' : ''}>{show(k, mine)}</td>
              <td className={both && b > a ? 'ahead' : ''}>{show(k, theirs)}</td>
            </tr>
          )
        })}</tbody>
      </table>
      {err && <p className="error" role="alert">{err}</p>}
      {sure && <p className="note">{tr('Danach seht ihr euch gegenseitig nicht mehr. Für eine neue Verbindung braucht ihr eine neue Anfrage.')}</p>}
      <button className="btn danger" onClick={() => void end()}>{sure ? tr('Wirklich beenden') : tr('Freundschaft beenden')}</button>
    </Sheet>
  )
}
