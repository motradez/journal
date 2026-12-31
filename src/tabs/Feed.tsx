import { useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { postWindow } from '../lib/berlin'
import { notSetUp, saveProfile, type Friend, type Profile } from '../lib/community'
import { createPost, dropPost, faceOf, keyOf, LIMIT, listOf, loadFaces, merge, onScreen, PAGE, picturesOf, postOf, postPeople, react, readNotices, readPosts, setFace, setList, size, useFeeds, type Mode, type Notice, type Person, type Post, type Quoted } from '../lib/feed'
import { lang, LOCALE, tr } from '../lib/lang'
import { shrink, shrinkFace } from '../lib/photo'
import { AddPerson, Bell, Close, Dots, Heart, Left, Mark, Pen, Picture, ReplyIcon, RepostIcon, Right, ViewsIcon } from '../ui/icons'
import { Field, Segmented, Sheet } from '../ui/ui'

type View = { t: 'home' } | { t: 'thread'; id: string } | { t: 'user'; who: Person } | { t: 'tag'; tag: string } | { t: 'marks' } | { t: 'notices' }
type Draft = { reply?: Post; quote?: Post }
type Kind = 'lesson' | 'memory'
type Go = { open: (v: View) => void; write: (d: Draft) => void; menu: (p: Post) => void; share: (p: Post) => void; zoom: (photos: string[], at: number) => void; person: (handle: string) => Person | undefined; fail: () => void; me: string }

const failed = () => tr('Das hat nicht geklappt. Prüfe dein Internet und versuch es noch einmal.')
const short = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const long = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
const date = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const ago = (at: string) => {
  const m = Math.floor((Date.now() - +new Date(at)) / 60e3)
  return m < 1 ? tr('Jetzt') : m < 60 ? tr('{0} Min.', m) : m < 1440 ? tr('{0} Std.', Math.floor(m / 60)) : (new Date(at).getFullYear() === new Date().getFullYear() ? short : date).format(new Date(at))
}
const left = (ms: number) => {
  const m = Math.max(1, Math.ceil(ms / 60e3)), h = Math.floor(m / 60)
  return h >= 48 ? tr('{0} Tage', Math.floor(h / 24)) : h ? tr('{0} Std. {1} Min.', h, m % 60) : tr('{0} Min.', m)
}
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 })

export function Pic({ who }: { who: { user_id: string; name: string } }) {
  useFeeds()
  const photo = faceOf(who.user_id)
  return photo ? <img className="face" src={photo} alt="" /> : <span className="face" aria-hidden="true">{[...who.name.trim()][0]?.toUpperCase()}</span>
}

const PARTS = /(@[a-z0-9_]{3,15}|#[\p{L}\p{N}_]+|https?:\/\/[^\s<>"]+)/giu
function Rich({ text, go }: { text: string; go: Go }) {
  return <>{text.split(PARTS).map((s, i) => {
    if (!(i % 2)) return s
    if (s[0] === '#') return <button key={i} className="x-link" onClick={() => go.open({ t: 'tag', tag: s.slice(1) })}>{s}</button>
    if (s[0] === '@') {
      const who = go.person(s.slice(1).toLowerCase())
      return who ? <button key={i} className="x-link" onClick={() => go.open({ t: 'user', who })}>{s}</button> : s
    }
    return <a key={i} className="x-link" href={s} target="_blank" rel="noopener noreferrer">{s.replace(/^https?:\/\/(www\.)?/, '')}</a>
  })}</>
}

function Photos({ id, n, go, flat }: { id: string; n: number; go: Go; flat?: boolean }) {
  const all = picturesOf(id)
  if (!n) return null
  return (
    <div className={`x-photos n${n}`}>
      {Array.from({ length: n }, (_, i) => {
        const src = all?.[i], img = src && <img src={src} alt={tr('Foto {0} von {1}', i + 1, n)} />
        return flat ? <span key={i}>{img}</span> : <button key={i} disabled={!src} aria-label={tr('Foto {0} von {1}', i + 1, n)} onClick={() => go.zoom(all!, i)}>{img}</button>
      })}
    </div>
  )
}

function QuoteBox({ q, go }: { q: Quoted; go: Go }) {
  if (!q.id) return <p className="x-quote off">{tr('Diesen Beitrag kannst du nicht sehen.')}</p>
  return (
    <div className="x-quote" role="button" tabIndex={0} onClick={() => go.open({ t: 'thread', id: q.id! })} onKeyDown={(e) => e.key === 'Enter' && go.open({ t: 'thread', id: q.id! })}>
      <p className="x-by"><Pic who={q} /><b>{q.name}</b><span>@{q.handle} · {ago(q.at)}</span></p>
      {q.text && <p className="x-text">{q.text}</p>}
      <Photos id={q.id} n={q.photos} go={go} flat />
    </div>
  )
}

function Bar({ p, go }: { p: Post; go: Go }) {
  const act = (kind: 'like' | 'mark') => void react(p, kind).catch(go.fail)
  const num = (n: number) => (n ? compact.format(n) : '')
  return (
    <div className="x-bar">
      <button className="reply" aria-label={tr('Antworten, {0} bisher', p.replies)} onClick={() => go.write({ reply: p })}><i><ReplyIcon /></i>{num(p.replies)}</button>
      <button className={`repost ${p.reposted ? 'on' : ''}`} aria-label={tr('Teilen, {0} bisher', p.reposts)} aria-pressed={p.reposted} onClick={() => go.share(p)}><i><RepostIcon /></i>{num(p.reposts)}</button>
      <button className={`like ${p.liked ? 'on' : ''}`} aria-label={tr('Gefällt mir, {0} bisher', p.likes)} aria-pressed={p.liked} onClick={() => act('like')}>
        <i><motion.span key={String(p.liked)} initial={p.liked ? { scale: 0.4 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.55, duration: 0.5 }}><Heart on={p.liked} /></motion.span></i>{num(p.likes)}
      </button>
      <span aria-label={tr('{0} Aufrufe', p.views)}><i><ViewsIcon /></i>{num(p.views)}</span>
      <button className={`mark ${p.marked ? 'on' : ''}`} aria-label={tr('Merken')} aria-pressed={p.marked} onClick={() => act('mark')}><i><Mark on={p.marked} /></i></button>
    </div>
  )
}

/** Merkt, wann ein Beitrag ins Bild kommt: Erst dann laden seine Fotos und zählt der Aufruf. */
function useOnScreen(p: Post, me: string) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) onScreen(p.id, p.photos, p.user_id === me, p.quote) }, { rootMargin: '200px' })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [p.id])
  return ref
}

function Row({ p, go, line, big, plain }: { p: Post; go: Go; line?: boolean; big?: boolean; plain?: boolean }) {
  const ref = useOnScreen(p, go.me)
  const who = () => go.open({ t: 'user', who: p })
  const tap = (e: MouseEvent) => {
    if (big || (e.target as Element).closest('button, a, [role=button]') || getSelection()?.toString()) return
    go.open({ t: 'thread', id: p.id })
  }
  const context = p.via ? <><RepostIcon />{p.via === go.me ? tr('Du hast das geteilt') : tr('{0} hat das geteilt', p.via_name ?? '')}</> : p.kind && !plain ? <><Pen />{p.kind === 'lesson' ? tr('Lektion der Woche') : tr('Moment der Woche')}</> : null
  const more = <button className="x-more" aria-label={tr('Mehr')} onClick={() => go.menu(p)}><Dots /></button>
  const body = (
    <>
      {p.to && !line && !plain && <p className="x-to">{tr('Antwort an')} <span>@{p.to}</span></p>}
      {p.text && <p className="x-text"><Rich text={p.text} go={go} /></p>}
      <Photos id={p.id} n={p.photos} go={go} />
      {p.quote && <QuoteBox q={p.quote} go={go} />}
    </>
  )
  if (big) return (
    <article ref={ref} className="x-post big">
      {context && <p className="x-context">{context}</p>}
      <header className="x-head"><button onClick={who} aria-label={p.name}><Pic who={p} /></button><button className="x-name" onClick={who}><b>{p.name}</b><span>@{p.handle}</span></button>{more}</header>
      {body}
      <p className="x-when">{long.format(new Date(p.at))} · {date.format(new Date(p.at))} · <b>{compact.format(p.views)}</b> {tr('Aufrufe')}</p>
      <Bar p={p} go={go} />
    </article>
  )
  return (
    <article ref={ref} className={`x-post ${line ? 'line' : ''}`} onClick={tap}>
      {context && <p className="x-context">{context}</p>}
      <button className="x-face" onClick={who} aria-label={p.name}><Pic who={p} /></button>
      <div>
        <header className="x-by"><button onClick={who}><b>{p.name}</b></button><span>@{p.handle}</span><button className="x-time" aria-label={tr('Unterhaltung öffnen, {0}', ago(p.at))} onClick={() => go.open({ t: 'thread', id: p.id })}>· {ago(p.at)}</button>{more}</header>
        {body}
        <Bar p={p} go={go} />
      </div>
    </article>
  )
}

/** Lädt eine Liste, hält sie frisch und lädt beim Scrollen nach. */
function useList(mode: Mode, arg?: string) {
  useFeeds()
  const key = keyOf(mode, arg)
  const [state, setState] = useState<'load' | 'ok' | 'offline' | 'missing'>(listOf(key) ? 'ok' : 'load')
  const [waiting, setWaiting] = useState<Post[] | null>(null)
  const [end, setEnd] = useState(false)
  const busy = useRef(false)
  const load = useCallback(async (quiet = false) => {
    try {
      const fresh = await readPosts(mode, arg), old = listOf(key)
      setState('ok')
      const known = new Set(old?.map((p) => p.id))
      // Wer gerade liest, dem springt nichts weg: Neues wartet hinter einem Knopf.
      if (quiet && old && scrollY > 240 && fresh.some((p) => !known.has(p.id) && p.sort > (old[0]?.sort ?? ''))) return setWaiting(fresh)
      setWaiting(null)
      setList(key, mode === 'thread' ? fresh : merge(fresh, old))
    } catch (e) { setState(notSetUp(e) ? 'missing' : 'offline') }
  }, [key])
  useEffect(() => {
    void load()
    const wake = () => document.visibilityState === 'visible' && void load(true)
    const every = setInterval(wake, 45_000)
    document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', wake) }
  }, [load])
  const list = listOf(key)
  const more = async () => {
    const last = list?.at(-1)
    if (busy.current || end || !last || mode === 'thread' || list!.length < PAGE) return
    busy.current = true
    try {
      const older = await readPosts(mode, arg, last.sort), now = listOf(key) ?? [], ids = new Set(now.map((p) => p.id))
      if (older.length < PAGE) setEnd(true)
      setList(key, [...now, ...older.filter((p) => !ids.has(p.id))])
    } catch { /* beim nächsten Scrollen wieder */ }
    busy.current = false
  }
  return { list, state, load, more, waiting: waiting && (() => { setList(key, merge(waiting, listOf(key))); setWaiting(null); scrollTo({ top: 0 }) }), fresh: waiting ? waiting.filter((p) => !list?.some((x) => x.id === p.id)).length : 0 }
}

function Status({ state, retry }: { state: string; retry: () => void }) {
  if (state === 'missing') return <p className="empty x-pad">{tr('Der Feed ist in der Datenbank noch nicht eingerichtet.')}</p>
  if (state === 'offline') return <div className="x-pad"><p className="empty">{tr('Keine Verbindung. Beiträge siehst du nur mit Internet.')}</p><button className="btn add" onClick={retry}>{tr('Noch einmal versuchen')}</button></div>
  return null
}

function Posts({ mode, arg, go, empty, tick }: { mode: Mode; arg?: string; go: Go; empty: string; tick: number }) {
  const { list, state, load, more, waiting, fresh } = useList(mode, arg)
  const foot = useRef<HTMLDivElement>(null)
  const latest = useRef(more)
  latest.current = more
  useEffect(() => { if (tick) void load() }, [tick])
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) void latest.current() }, { rootMargin: '600px' })
    io.observe(foot.current!)
    return () => io.disconnect()
  }, [list?.length])
  return (
    <>
      {waiting && <button className="x-new" onClick={waiting}>{fresh === 1 ? tr('1 neuen Beitrag zeigen') : tr('{0} neue Beiträge zeigen', fresh)}</button>}
      {(!list || state === 'missing') && <Status state={state} retry={() => void load()} />}
      {list?.length === 0 && <p className="empty x-pad">{empty}</p>}
      {list?.map((p) => <Row key={p.id} p={p} go={go} />)}
      <div ref={foot} />
    </>
  )
}

function Thread({ id, go, tick, back }: { id: string; go: Go; tick: number; back: () => void }) {
  const { list, state, load } = useList('thread', id)
  useEffect(() => { if (tick) void load() }, [tick])
  const all = list ?? [postOf(id)].filter((p) => !!p)
  const p = all.find((x) => x.id === id)
  if (!p) return list ? <div className="x-pad"><p className="empty">{tr('Diesen Beitrag gibt es nicht mehr.')}</p><button className="btn add" onClick={back}>{tr('Zurück')}</button></div> : <Status state={state} retry={() => void load()} />
  const up = (x: Post) => all.find((y) => y.id === (x.parent ?? x.root))
  const above: Post[] = []
  for (let x = up(p); x; x = up(x)) above.unshift(x)
  const under = (x: Post) => all.filter((y) => (y.parent ?? y.root) === x.id).sort((a, b) => a.at.localeCompare(b.at))
  return (
    <>
      {above.map((x) => <Row key={x.id} p={x} go={go} line />)}
      <Row key={p.id} p={p} go={go} big />
      <button className="x-answer" onClick={() => go.write({ reply: p })}><Pic who={{ user_id: go.me, name: go.person('')?.name ?? '' }} /><span>{tr('Deine Antwort')}</span><b>{tr('Antworten')}</b></button>
      {under(p).map((x) => {
        const next = under(x)[0]
        return next ? [<Row key={x.id} p={x} go={go} line />, <Row key={next.id} p={next} go={go} plain />] : <Row key={x.id} p={x} go={go} plain />
      })}
    </>
  )
}

function User({ who, go, tick, edit }: { who: Person; go: Go; tick: number; edit: () => void }) {
  const mine = who.user_id === go.me
  const [tab, setTab] = useState<Mode>('user')
  const tabs: [Mode, string][] = [['user', tr('Beiträge')], ['replies', lang === 'en' ? 'Replies' : 'Antworten'], ['media', tr('Fotos')], ...(mine ? [['likes', tr('Gefällt mir')] as [Mode, string]] : [])]
  return (
    <>
      <header className="x-user"><Pic who={who} />{mine && <button className="x-btn line" onClick={edit}>{tr('Profil bearbeiten')}</button>}<h2>{who.name}</h2><p>@{who.handle}</p></header>
      <div className="x-tabs" role="group" aria-label={tr('Bereiche')}>{tabs.map(([m, l]) => <button key={m} aria-pressed={m === tab} onClick={() => setTab(m)}><span>{l}</span></button>)}</div>
      <Posts key={tab} mode={tab} arg={who.user_id} go={go} tick={tick} empty={tr('Hier ist noch nichts.')} />
    </>
  )
}

const SAID: Record<Notice['what'], string> = { like: tr('gefällt dein Beitrag'), repost: tr('hat deinen Beitrag geteilt'), reply: tr('hat dir geantwortet'), quote: tr('hat dich zitiert'), mention: tr('hat dich erwähnt') }
const SIGN: Record<Notice['what'], ReactNode> = { like: <Heart on />, repost: <RepostIcon />, reply: <ReplyIcon />, quote: <Pen />, mention: <span>@</span> }
function Notices({ list, seen, go }: { list: Notice[] | null; seen: string; go: Go }) {
  if (!list) return <p className="empty x-pad">{tr('Einen Moment …')}</p>
  if (!list.length) return <p className="empty x-pad">{tr('Noch nichts. Hier siehst du, wem deine Beiträge gefallen und wer dir antwortet.')}</p>
  return <>{list.map((n) => (
    <button key={n.what + n.at + n.user_id} className={`x-notice n-${n.what} ${n.at > seen ? 'new' : ''}`} onClick={() => go.open({ t: 'thread', id: n.post_id })}>
      <i>{SIGN[n.what]}</i><Pic who={n} /><span><b>{n.name}</b> {SAID[n.what]} <em>· {ago(n.at)}</em>{n.text && <small>{n.text}</small>}</span>
    </button>
  ))}</>
}

const seenKey = (me: string) => `journal:notices:${me}`
export function Feed({ me, profile, friends, onFriend, onChanged, memories }: { me: string; profile: Profile; friends: Friend[]; onFriend: () => void; onChanged: () => Promise<void>; memories: ReactNode }) {
  const [stack, setStack] = useState<{ v: View; y: number }[]>([{ v: { t: 'home' }, y: 0 }])
  const [now, setNow] = useState(Date.now)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [menu, setMenu] = useState<Post | null>(null)
  const [share, setShare] = useState<Post | null>(null)
  const [zoom, setZoom] = useState<{ photos: string[]; at: number } | null>(null)
  const [edit, setEdit] = useState(false)
  const [tick, setTick] = useState(0)
  const [err, setErr] = useState('')
  const [notices, setNotices] = useState<Notice[] | null>(null)
  const [seen, setSeen] = useState(() => localStorage.getItem(seenKey(me)) ?? '')
  const top = stack.at(-1)!, view = top.v
  const win = postWindow(now)
  const self: Person = { user_id: me, name: profile.name, handle: profile.handle ?? '' }

  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'visible') return
      setNow(Date.now())
      void readNotices().then(setNotices, () => {})
      void loadFaces().catch(() => {})
    }
    look()
    const a = setInterval(look, 60_000), b = setInterval(() => setNow(Date.now()), 15_000)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(a); clearInterval(b); document.removeEventListener('visibilitychange', look) }
  }, [])
  const place = useRef(stack.length)
  useEffect(() => {
    if (place.current !== stack.length) scrollTo(0, stack.length < place.current ? top.y : 0)
    place.current = stack.length
  }, [stack])
  useEffect(() => {
    if (!err) return
    const t = setTimeout(() => setErr(''), 5000)
    return () => clearTimeout(t)
  }, [err])

  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
  const latest = notices?.[0]?.at ?? ''
  const go: Go = {
    me,
    open: (v) => setStack((s) => {
      const cur = s.at(-1)!
      if (JSON.stringify(cur.v) === JSON.stringify(v) || (v.t === 'thread' && cur.v.t === 'thread' && cur.v.id === v.id) || (v.t === 'user' && cur.v.t === 'user' && cur.v.who.user_id === v.who.user_id)) return s
      return [...s.slice(0, -1), { ...cur, y: scrollY }, { v: v.t === 'user' ? { t: 'user', who: { user_id: v.who.user_id, name: v.who.name, handle: v.who.handle } } : v, y: 0 }]
    }),
    write: setDraft, menu: setMenu, share: setShare,
    zoom: (photos, at) => setZoom({ photos, at }),
    person: (h) => (!h || h === self.handle ? self : (friends.find((f) => f.handle === h) as Person | undefined)),
    fail: () => setErr(failed()),
  }
  const openNotices = () => { go.open({ t: 'notices' }); void readNotices().then(setNotices, () => {}) }
  // Erst beim Verlassen gilt alles als gelesen, sonst wäre die Markierung sofort weg.
  const leave = () => { if (view.t === 'notices' && latest) { localStorage.setItem(seenKey(me), latest); setSeen(latest) } back() }
  const news = notices?.filter((n) => n.at > seen).length ?? 0
  const title = view.t === 'thread' ? tr('Beitrag') : view.t === 'user' ? view.who.name : view.t === 'tag' ? '#' + view.tag : view.t === 'marks' ? tr('Gemerkt') : tr('Mitteilungen')

  return (
    <div className="x">
      {view.t === 'home' ? (
        <header className="x-top">
          <button aria-label={tr('Dein Profil')} onClick={() => go.open({ t: 'user', who: self })}><Pic who={self} /></button>
          <h1>Feed</h1>
          <button className="x-icon" aria-label={tr('Freund hinzufügen')} onClick={onFriend}><AddPerson /></button>
          <button className="x-icon" aria-label={tr('Gemerkt')} onClick={() => go.open({ t: 'marks' })}><Mark /></button>
          <button className="x-icon" aria-label={news ? tr('Mitteilungen, {0} neu', news) : tr('Mitteilungen')} onClick={openNotices}><Bell />{news > 0 && <b>{news > 9 ? '9+' : news}</b>}</button>
        </header>
      ) : <header className="x-top sub"><button className="x-icon" aria-label={tr('Zurück')} onClick={leave}><Left /></button><h1>{title}</h1></header>}
      {err && <p className="error x-pad" role="alert">{err}</p>}
      {view.t === 'home' && (
        <>
          {win.open ? (
            <button className="x-answer start" onClick={() => setDraft({})}><Pic who={self} /><span>{tr('Was hast du diese Woche gelernt?')}<small>{tr('Noch {0} offen', left(win.at - now))}</small></span><b>{tr('Posten')}</b></button>
          ) : <p className="x-closed"><b>{tr('Posten geht sonntags ab 15 Uhr')}</b>{tr('Berliner Zeit, noch {0}. Antworten und Herzen gehen immer.', left(win.at - now))}</p>}
          <div className="x-memories">{memories}</div>
          <Posts mode="home" go={go} tick={tick} empty={friends.length ? win.open ? tr('Noch keine Beiträge. Schreib den ersten.') : tr('Noch keine Beiträge. Am Sonntag um 15 Uhr geht es los.') : tr('Noch ist hier niemand. Füge Freunde hinzu, dann seht ihr eure Beiträge.')} />
        </>
      )}
      {view.t === 'thread' && <Thread key={view.id} id={view.id} go={go} tick={tick} back={leave} />}
      {view.t === 'user' && <User key={view.who.user_id} who={view.who.user_id === me ? self : view.who} go={go} tick={tick} edit={() => setEdit(true)} />}
      {view.t === 'tag' && <Posts key={view.tag} mode="tag" arg={view.tag} go={go} tick={tick} empty={tr('Hier ist noch nichts.')} />}
      {view.t === 'marks' && <Posts mode="marks" go={go} tick={tick} empty={tr('Tippe bei einem Beitrag auf das Lesezeichen, dann findest du ihn hier. Das siehst nur du.')} />}
      {view.t === 'notices' && <Notices list={notices} seen={seen} go={go} />}
      <AnimatePresence>
        {draft && <Composer key="write" me={self} draft={draft} open={win.open} onClose={() => setDraft(null)} onDone={() => { setDraft(null); setTick((n) => n + 1) }} />}
        {share && (
          <Sheet key="share" title={tr('Reposten')} onClose={() => setShare(null)}>
            <button className="x-row" onClick={() => { void react(share, 'repost').catch(go.fail); setShare(null) }}><RepostIcon /><span>{share.reposted ? tr('Nicht mehr teilen') : tr('Reposten')}<small>{tr('Sichtbar nur für Freunde, die den Beitrag ohnehin sehen dürfen')}</small></span></button>
            <button className="x-row" disabled={!win.open} onClick={() => { const q = share; setShare(null); setDraft({ quote: q }) }}><Pen /><span>{tr('Zitieren')}<small>{win.open ? tr('Mit deinem eigenen Text dazu') : tr('Geht sonntags ab 15 Uhr')}</small></span></button>
          </Sheet>
        )}
        {menu && <Menu key="menu" p={menu} me={me} onClose={() => setMenu(null)} onUser={(who) => { setMenu(null); go.open({ t: 'user', who }) }} />}
        {edit && <EditProfile key="edit" me={self} onClose={() => setEdit(false)} onSaved={onChanged} />}
      </AnimatePresence>
      {zoom && <Zoom {...zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

function Menu({ p, me, onClose, onUser }: { p: Post; me: string; onClose: () => void; onUser: (p: Person) => void }) {
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [people, setPeople] = useState<{ like: Person[]; repost: Person[] } | null>(null)
  useEffect(() => { Promise.all([postPeople(p.id, 'like'), postPeople(p.id, 'repost')]).then(([like, repost]) => setPeople({ like, repost }), () => {}) }, [])
  const drop = async () => {
    if (!sure) return setSure(true)
    setBusy(true)
    try { await dropPost(p); onClose() } catch { setErr(failed()); setBusy(false) }
  }
  const group = (title: string, l?: Person[]) => l && l.length > 0 && <><h3 className="x-group">{title}</h3><ul className="rows">{l.map((w) => <li key={w.user_id}><button onClick={() => onUser(w)}><Pic who={w} /><span>{w.name}<span>@{w.handle}</span></span></button></li>)}</ul></>
  return (
    <Sheet title={tr('Beitrag von {0}', p.name)} onClose={onClose}>
      {group(tr('Gefällt'), people?.like)}
      {group(tr('Geteilt von'), people?.repost)}
      {p.text && <button className="btn" onClick={() => void navigator.clipboard.writeText(p.text).then(() => setCopied(true), () => setErr(tr('Kopieren ging nicht.')))}>{copied ? tr('Kopiert') : tr('Text kopieren')}</button>}
      {sure && <p className="note">{tr('Der Beitrag verschwindet für alle. Das lässt sich nicht rückgängig machen.')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {(p.user_id === me || (p.root && p.owner === me)) && <button className="btn danger" disabled={busy} onClick={() => void drop()}>{sure ? tr('Wirklich löschen') : tr('Löschen')}</button>}
    </Sheet>
  )
}

function Ring({ n }: { n: number }) {
  const rest = LIMIT - n, over = rest < 0
  return (
    <span className={`x-ring ${over ? 'over' : rest <= 20 ? 'near' : ''}`} role="status" aria-label={rest <= 20 ? tr('Noch {0} Zeichen', rest) : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="10" pathLength="1" strokeDasharray={`${Math.min(1, n / LIMIT)} 1`} /></svg>
      {rest <= 20 && <b>{rest}</b>}
    </span>
  )
}

function Composer({ me, draft, open, onClose, onDone }: { me: Person; draft: Draft; open: boolean; onClose: () => void; onDone: () => void }) {
  const { reply, quote } = draft
  const key = `journal:draft:${me.user_id}:${reply?.id ?? quote?.id ?? 'post'}`
  const [text, setText] = useState(() => sessionStorage.getItem(key) ?? '')
  const [photos, setPhotos] = useState<string[]>([])
  const [kind, setKind] = useState<Kind>('lesson')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const n = size(text), ready = (n > 0 || photos.length > 0) && n <= LIMIT && (!!reply || open)
  useEffect(() => {
    sessionStorage.setItem(key, text)
    const a = area.current!
    a.style.height = 'auto'
    a.style.height = a.scrollHeight + 'px'
  }, [text])
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true); setErr('')
    for (const f of [...files].slice(0, 4 - photos.length)) {
      try { const p = await shrink(f, 330_000); setPhotos((l) => (l.length < 4 ? [...l, p] : l)) } catch { setErr(tr('Dieses Foto lässt sich nicht öffnen. Nimm ein anderes, am besten JPG oder PNG.')) }
    }
    if (files.length > 4 - photos.length) setErr(tr('Höchstens 4 Fotos je Beitrag.'))
    setBusy(false)
  }
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true); setErr('')
    try {
      await createPost({ text: text.trim(), photos, kind, reply: reply?.id, quote: quote?.id })
      sessionStorage.removeItem(key)
      onDone()
    } catch (x) {
      const m = (x as Error)?.message ?? ''
      setErr(/closed/.test(m) ? tr('Posten geht sonntags von 15 Uhr bis Mitternacht, Berliner Zeit.') : /too many/.test(m) ? tr('Das waren sehr viele auf einmal. Mach später weiter.') : failed())
      setBusy(false)
    }
  }
  return (
    <Sheet title={reply ? tr('Antworten') : quote ? tr('Zitieren') : tr('Neuer Beitrag')} onClose={onClose}>
      <form className="x-write" onSubmit={send}>
        {reply && <div className="x-post line still"><span className="x-face"><Pic who={reply} /></span><div><p className="x-by"><b>{reply.name}</b><span>@{reply.handle} · {ago(reply.at)}</span></p>{reply.text && <p className="x-text">{reply.text}</p>}<p className="x-to">{tr('Antwort an')} <span>@{reply.handle}</span></p></div></div>}
        <div className="x-field">
          <Pic who={me} />
          <textarea ref={area} data-autofocus rows={2} aria-label={tr('Text')} placeholder={reply ? tr('Deine Antwort') : kind === 'lesson' ? tr('Was hast du diese Woche gelernt?') : tr('Welcher Moment soll bleiben?')} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {photos.length > 0 && <div className="x-picked">{photos.map((p, i) => <span key={i}><img src={p} alt={tr('Foto {0} von {1}', i + 1, photos.length)} /><button type="button" aria-label={tr('Foto entfernen')} onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))}><Close /></button></span>)}</div>}
        {quote && <div className="x-quote still"><p className="x-by"><Pic who={quote} /><b>{quote.name}</b><span>@{quote.handle}</span></p><p className="x-text">{quote.text}</p></div>}
        {!reply && <Segmented<Kind> label={tr('Art')} value={kind} onChange={setKind} options={[['lesson', tr('Lektion')], ['memory', tr('Moment')]]} />}
        {!reply && !open && <p className="note">{tr('Posten geht sonntags von 15 Uhr bis Mitternacht, Berliner Zeit.')}</p>}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="x-tools">
          <label className={`x-icon pick ${photos.length > 3 ? 'off' : ''}`}><Picture /><input type="file" accept="image/*" multiple aria-label={tr('Fotos hinzufügen')} disabled={busy || photos.length > 3} onChange={(e) => { void add(e.target.files); e.target.value = '' }} /></label>
          <Ring n={n} />
          <button className="x-btn" disabled={!ready || busy}>{busy ? tr('Einen Moment …') : reply ? tr('Antworten') : tr('Posten')}</button>
        </div>
        <p className="note">{reply ? tr('Alle, die den Beitrag sehen, sehen auch deine Antwort und deinen Namen.') : tr('Alle deine Freunde sehen den Beitrag, auch neue. Der Aufnahmeort wird aus Fotos entfernt.')}</p>
      </form>
    </Sheet>
  )
}

function EditProfile({ me, onClose, onSaved }: { me: Person; onClose: () => void; onSaved: () => Promise<void> }) {
  useFeeds()
  const old = faceOf(me.user_id) ?? null
  const [face, setPhoto] = useState(old)
  const [name, setName] = useState(me.name)
  const [handle, setHandle] = useState(me.handle)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const good = /^[a-z0-9_]{3,15}$/.test(handle)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      await saveProfile(me.user_id, { name: name.trim(), handle })
      if (face !== old) await setFace(face)
      await onSaved()
      onClose()
    } catch (x) {
      setErr((x as { code?: string })?.code === '23505' ? tr('Diesen Kontonamen gibt es schon.') : failed())
      setBusy(false)
    }
  }
  return (
    <Sheet title={tr('Profil bearbeiten')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="x-me">{face ? <img className="face" src={face} alt="" /> : <span className="face" aria-hidden="true">{[...name.trim()][0]?.toUpperCase()}</span>}
          <label className="btn pick">{tr('Foto wählen')}<input type="file" accept="image/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) shrinkFace(f).then((p) => { setErr(''); setPhoto(p) }, () => setErr(tr('Dieses Foto lässt sich nicht öffnen. Nimm ein anderes, am besten JPG oder PNG.'))) }} /></label>
          {face && <button type="button" className="btn plain" onClick={() => setPhoto(null)}>{tr('Entfernen')}</button>}
        </div>
        <Field label={tr('Dein Name')}><input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={tr('Kontoname')}><span className="x-at"><i>@</i><input required maxLength={15} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={handle} aria-invalid={!good} onChange={(e) => { setErr(''); setHandle(e.target.value.toLowerCase().replace(/^@/, '')) }} /></span></Field>
        <p className="note">{tr('3 bis 15 Zeichen: a bis z, Zahlen und _. Damit finden dich andere.')}</p>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy || !name.trim() || !good}>{busy ? tr('Einen Moment …') : tr('Speichern')}</button>
      </form>
    </Sheet>
  )
}

function Zoom({ photos, at, onClose }: { photos: string[]; at: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current!.showModal(); strip.current!.scrollTo({ left: at * strip.current!.clientWidth, behavior: 'instant' }) }, [])
  const step = (d: number) => strip.current!.scrollBy({ left: d * strip.current!.clientWidth, behavior: 'smooth' })
  return (
    <dialog ref={ref} className="x-zoom" aria-label={tr('Foto')} onClose={onClose} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1) }}>
      <div ref={strip} onClick={() => ref.current!.close()}>{photos.map((p, i) => <img key={i} src={p} alt={tr('Foto {0} von {1}', i + 1, photos.length)} />)}</div>
      <button className="x-icon close" aria-label={tr('Schließen')} onClick={() => ref.current!.close()}><Close /></button>
      {photos.length > 1 && <><button className="x-icon prev" aria-label={tr('Zurück')} onClick={() => step(-1)}><Left /></button><button className="x-icon next" aria-label={tr('Weiter')} onClick={() => step(1)}><Right /></button></>}
    </dialog>
  )
}

