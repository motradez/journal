import { clean, only, recentPeriods, statsFor, type Share, type Stats } from './compare'
import { today } from './dates'
import { tr } from './lang'
import type { Store } from './store'
import { supabase } from './supabase'

export type Profile = { user_id: string; name: string; share: Share[]; handle?: string }
export type Friend = Profile & { stats: Record<string, Stats> }

const INVITE = 'journal:invite'
const CODE = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i
/** Aus eingefügtem Link oder bloßem Code. */
export const codeIn = (text: string) => text.match(CODE)?.[0].toLowerCase() ?? null
export const inviteLink = (code: string) => `${location.origin}${location.pathname}#einladung=${code}`

/** Der Code steht hinter #, damit er nie an einen Server geht, und verschwindet gleich aus der Adresse. */
function catchInvite() {
  if (!location.hash.startsWith('#einladung=')) return false
  const code = codeIn(location.hash)
  history.replaceState(null, '', location.pathname + location.search)
  if (code) sessionStorage.setItem(INVITE, code)
  return !!code
}
if (typeof location !== 'undefined') {
  catchInvite()
  addEventListener('hashchange', () => catchInvite() && location.reload())
}
export const pendingInvite = () => sessionStorage.getItem(INVITE)
export const keepInvite = (code: string) => sessionStorage.setItem(INVITE, code)
export const dropInvite = () => sessionStorage.removeItem(INVITE)

export const ok = <T,>({ data, error }: { data: T; error: { message: string; code?: string } | null }) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data
}
/** Die Tabellen gibt es noch nicht: supabase/community.sql wurde nicht ausgeführt. */
export const notSetUp = (e: unknown) => ['PGRST205', 'PGRST202', '42P01'].includes((e as { code?: string })?.code ?? '')

export const problem = (e: unknown) =>
  /invite invalid/.test((e as Error)?.message) ? tr('Diese Einladung ist abgelaufen, schon benutzt oder deine eigene. Frag nach einem neuen Link.')
  : tr('Das hat nicht geklappt. Prüfe dein Internet und versuch es noch einmal.')

export const inviteName = async (code: string) => ok(await supabase!.rpc('invite_name', { invite: code })) as string | null
export const acceptInvite = async (code: string) => void ok(await supabase!.rpc('accept_invite', { invite: code }))
export const createInvite = async (me: string) => (ok(await supabase!.from('invites').insert({ owner: me }).select('code').single()) as { code: string }).code

export type Allowed = { email: string; joined: boolean }
/** Freigegebene E-Mails, null für alle außer dem Betreiber der App. */
export async function loadAllowed(): Promise<Allowed[] | null> {
  if (!ok(await supabase!.rpc('is_owner'))) return null
  return ok(await supabase!.from('allowed_emails').select('email,joined').order('added_at', { ascending: false })) as Allowed[]
}
export const allowEmail = async (email: string) => {
  const { error } = await supabase!.from('allowed_emails').insert({ email: email.trim().toLowerCase() })
  if (error && error.code !== '23505') ok({ data: null, error }) // steht schon drauf
}
export const forbidEmail = async (email: string) => void ok(await supabase!.from('allowed_emails').delete().eq('email', email))

export async function loadPeople(me: string, periods: string[]): Promise<{ me: Profile | null; friends: Friend[] }> {
  const [people, sums] = await Promise.all([
    // Vor der Aktualisierung der Datenbank gibt es noch keine Kontonamen.
    supabase!.from('profiles').select('user_id,name,share,handle').then((r) => (r.error?.code === '42703' ? supabase!.from('profiles').select('user_id,name,share') : r)),
    supabase!.from('stats').select('user_id,period,data').in('period', periods),
  ])
  const all = ok(people) as Profile[]
  const byId = new Map<string, Record<string, Stats>>()
  for (const s of ok(sums) as { user_id: string; period: string; data: unknown }[]) byId.set(s.user_id, { ...byId.get(s.user_id), [s.period]: clean(s.data) })
  return {
    me: all.find((p) => p.user_id === me) ?? null,
    friends: all.filter((p) => p.user_id !== me).map((p) => ({ ...p, stats: byId.get(p.user_id) ?? {} })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
  }
}
export const createProfile = async (me: string, name: string) => void ok(await supabase!.from('profiles').insert({ user_id: me, name }))
export const saveProfile = async (me: string, p: Partial<Pick<Profile, 'name' | 'share' | 'handle'>>) => void ok(await supabase!.from('profiles').update(p).eq('user_id', me))
export const endFriendship = async (me: string, friend: string) => {
  const [a, b] = [me, friend].sort()
  ok(await supabase!.from('friends').delete().eq('a', a).eq('b', b))
}

export type Memory = { user_id: string; text: string; tag: string; photo: string }
const photos = new Map<string, string>()
/** Fragt regelmäßig nur nach den Texten und lädt jedes Foto einmal. */
export async function loadMemories(week: string): Promise<Memory[]> {
  const list = ok(await supabase!.from('memories').select('user_id,text,tag').eq('week', week)) as Omit<Memory, 'photo'>[]
  const need = list.filter((m) => !photos.has(m.tag)).map((m) => m.user_id)
  if (need.length) for (const p of ok(await supabase!.from('memories').select('tag,photo').eq('week', week).in('user_id', need)) as { tag: string; photo: string }[]) photos.set(p.tag, p.photo)
  return list.flatMap((m) => (photos.has(m.tag) ? [{ ...m, photo: photos.get(m.tag)! }] : []))
}
export const saveMemory = async (me: string, week: string, text: string, photo: string) => void ok(await supabase!.from('memories').upsert({ user_id: me, week, text, photo }, { onConflict: 'user_id,week' }))
export const dropMemory = async (me: string, week: string) => void ok(await supabase!.from('memories').delete().eq('user_id', me).eq('week', week))

const sent = new Map<string, string>()
let seen = ''
/** Lädt nur Summen hoch, nur freigegebene und nur, wenn es ein Profil gibt. */
export async function publish(store: Store, me: string, force = false) {
  const now = today(), stamp = `${me} ${store.version} ${now}`
  if (!force && stamp === seen) return
  if (force) sent.clear()
  const all = Object.entries(statsFor(store, recentPeriods(now), now)).filter(([p, s]) => sent.get(me + p) !== JSON.stringify(s))
  if (all.length) {
    const mine = ok(await supabase!.from('profiles').select('share').eq('user_id', me).maybeSingle()) as Pick<Profile, 'share'> | null
    if (mine) {
      ok(await supabase!.from('stats').upsert(all.map(([period, s]) => ({ user_id: me, period, data: only(s, mine.share) })), { onConflict: 'user_id,period' }))
      for (const [p, s] of all) sent.set(me + p, JSON.stringify(s))
    }
  }
  seen = stamp
}
