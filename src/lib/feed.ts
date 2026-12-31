import { useSyncExternalStore } from 'react'
import { ok } from './community'
import { supabase } from './supabase'

export type Quoted = { id: string | null; user_id: string; name: string; handle: string; text: string; photos: number; at: string }
export type Post = {
  id: string; user_id: string; name: string; handle: string; owner: string; root: string | null; parent: string | null; to: string | null
  kind: 'lesson' | 'memory' | null; text: string; photos: number; at: string; sort: string; via: string | null; via_name: string | null
  replies: number; likes: number; reposts: number; views: number; liked: boolean; reposted: boolean; marked: boolean; quote: Quoted | null
}
export type Person = { user_id: string; name: string; handle: string }
export type Found = Person & { state: 'none' | 'sent' | 'received' | 'friend' }
export type Notice = Person & { what: 'like' | 'repost' | 'reply' | 'quote' | 'mention'; at: string; post_id: string; text: string }
export type Mode = 'home' | 'thread' | 'user' | 'replies' | 'media' | 'likes' | 'marks' | 'tag'
export const PAGE = 30
export const LIMIT = 280
/** Zählt wie die Datenbank: ein Emoji ist kein doppeltes Zeichen. */
export const size = (s: string) => [...s.trim()].length

const rpc = async <T,>(name: string, args?: object) => ok(await supabase!.rpc(name, args)) as T

// Freunde finden
export const findPeople = (q: string) => rpc<Found[]>('find_people', { q })
export const friendAsks = () => rpc<Found[]>('friend_asks')
export const askFriend = (other: string) => rpc<'friend' | 'sent'>('ask_friend', { other })
export const answerFriend = (other: string, yes: boolean) => rpc<void>('answer_friend', { other, yes })

// Ein kleiner Speicher für alle Listen, damit ein Herz überall gleichzeitig umspringt und Zurück sofort da ist.
const lists = new Map<string, Post[]>()
const faces = new Map<string, { tag: string; photo: string }>()
const pictures = new Map<string, string[]>()
const subs = new Set<() => void>()
let version = 0
const tell = () => { version++; subs.forEach((f) => f()) }
export const useFeeds = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => version)
export const keyOf = (mode: Mode, arg?: string) => `${mode} ${arg ?? ''}`
export const listOf = (key: string) => lists.get(key)
export const setList = (key: string, list: Post[]) => { lists.set(key, list); tell() }
export const postOf = (id: string) => { for (const l of lists.values()) { const p = l.find((x) => x.id === id); if (p) return p } }
const patch = (id: string, f: (p: Post) => Post) => { for (const [k, l] of lists) if (l.some((p) => p.id === id)) lists.set(k, l.map((p) => (p.id === id ? f(p) : p))); tell() }

export const readPosts = (mode: Mode, arg?: string, before?: string) => rpc<Post[]>('read_posts', { mode, arg: arg ?? null, before: before ?? null })
/** Neue erste Seite, ältere schon geladene Beiträge bleiben darunter stehen. */
export const merge = (fresh: Post[], old: Post[] = []) => {
  const end = fresh.at(-1)
  if (!end || fresh.length < PAGE) return fresh
  const ids = new Set(fresh.map((p) => p.id))
  return [...fresh, ...old.filter((p) => p.sort < end.sort && !ids.has(p.id))]
}

const COUNT = { like: ['liked', 'likes'], repost: ['reposted', 'reposts'], mark: ['marked', null] } as const
/** Springt sofort um und geht zurück, falls es nicht ankommt. */
export async function react(p: Post, kind: keyof typeof COUNT) {
  const [flag, count] = COUNT[kind], on = !p[flag]
  const set = (to: boolean) => patch(p.id, (x) => (x[flag] === to ? x : { ...x, [flag]: to, ...(count && { [count]: Math.max(0, x[count] + (to ? 1 : -1)) }) }))
  set(on)
  try { await rpc('react', { post: p.id, kind, turn_on: on }) } catch (e) { set(!on); throw e }
}
export async function createPost(p: { text: string; photos: string[]; kind: 'lesson' | 'memory'; reply?: string; quote?: string }) {
  const id = await rpc<string>('create_post', { body: p.text, pictures: p.photos, about: p.reply ? null : p.kind, reply_to: p.reply ?? null, quoting: p.quote ?? null })
  if (p.photos.length) pictures.set(id, p.photos)
  if (p.reply) patch(p.reply, (x) => ({ ...x, replies: x.replies + 1 }))
  return id
}
export async function dropPost(p: Post) {
  await rpc('drop_post', { post: p.id })
  for (const [k, l] of lists) lists.set(k, l.filter((x) => x.id !== p.id && x.root !== p.id))
  if (p.root) patch(p.parent ?? p.root, (x) => ({ ...x, replies: Math.max(0, x.replies - 1) }))
  tell()
}
export const postPeople = (post: string, kind: 'like' | 'repost') => rpc<Person[]>('post_people', { post, kind })
export const readNotices = () => rpc<Notice[]>('read_notices')

export const faceOf = (user: string) => faces.get(user)?.photo
export async function loadFaces() {
  const got = await rpc<{ user_id: string; tag: string; photo: string | null }[]>('friend_faces', { have: [...faces.values()].map((f) => f.tag) })
  const keep = new Set(got.map((g) => g.user_id))
  for (const id of [...faces.keys()]) if (!keep.has(id)) faces.delete(id)
  for (const g of got) if (g.photo) faces.set(g.user_id, { tag: g.tag, photo: g.photo })
  tell()
}
export const setFace = async (picture: string | null) => { await rpc('set_face', { picture }); await loadFaces() }

// Was gerade ins Bild kommt, wird gesammelt und in einem Rutsch geladen und als gesehen gezählt.
export const picturesOf = (id: string) => pictures.get(id)
const seen = new Set<string>(), wantPics = new Set<string>(), wantSeen = new Set<string>()
let timer = 0
export function onScreen(id: string, photos: number, own: boolean, quote?: Quoted | null) {
  if (photos && !pictures.has(id)) wantPics.add(id)
  if (quote?.id && quote.photos && !pictures.has(quote.id)) wantPics.add(quote.id)
  if (!own && !seen.has(id)) { seen.add(id); wantSeen.add(id) }
  if (!timer && (wantPics.size || wantSeen.size)) timer = window.setTimeout(flush, 60)
}
async function flush() {
  timer = 0
  const all = [...wantPics], ids = [...wantSeen]
  wantPics.clear(); wantSeen.clear()
  if (ids.length) void rpc('saw_posts', { ids }).catch(() => ids.forEach((i) => seen.delete(i)))
  for (let i = 0; i < all.length; i += 6) {
    try {
      const got = await rpc<{ post_id: string; n: number; photo: string }[]>('post_pictures', { ids: all.slice(i, i + 6) })
      for (const g of got) { const l = [...(pictures.get(g.post_id) ?? [])]; l[g.n - 1] = g.photo; pictures.set(g.post_id, l) }
      tell()
    } catch { /* beim nächsten Vorbeiscrollen wieder */ }
  }
}
