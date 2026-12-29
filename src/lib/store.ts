import type { Item } from './types'

export type Rec = { data: unknown; dirty: boolean; deleted: boolean }
export type Row = { id: string; data: unknown; deleted: boolean; updated_at?: string }

/**
 * Lokaler Speicher, eine Zeile je Datensatz. Lesen und Schreiben passieren sofort
 * und offline; `dirty` markiert, was noch zum Server muss.
 */
export class Store {
  version = 0
  full = false
  private recs = new Map<string, Rec>()
  private subs = new Set<() => void>()
  private prefix: string

  constructor(private storage: Storage, readonly ns: string) {
    this.prefix = `journal:${ns}:r:`
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)!
      if (k.startsWith(this.prefix)) this.load(k, storage.getItem(k))
    }
  }
  private load(key: string, raw: string | null) {
    const id = key.slice(this.prefix.length)
    if (raw === null) this.recs.delete(id)
    else {
      try {
        this.recs.set(id, JSON.parse(raw))
      } catch {
        /* beschädigte Zeile überspringen; der Server hat die letzte gute Fassung */
      }
    }
  }
  /** Änderungen aus einem zweiten Tab übernehmen. */
  onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(this.prefix)) {
      this.load(e.key, e.newValue)
      this.emit()
    }
  }
  private write(id: string, rec: Rec) {
    this.recs.set(id, rec)
    try {
      this.storage.setItem(this.prefix + id, JSON.stringify(rec))
      this.full = false
    } catch {
      this.full = true
    }
  }
  private emit() {
    this.version++
    this.subs.forEach((f) => f())
  }
  subscribe = (f: () => void) => {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  get<T>(id: string): T | undefined {
    const r = this.recs.get(id)
    return r && !r.deleted ? (r.data as T) : undefined
  }
  list<T>(prefix: string): Item<T>[] {
    const out: Item<T>[] = []
    for (const [id, r] of this.recs) if (!r.deleted && id.startsWith(prefix)) out.push({ id, data: r.data as T })
    return out
  }
  set(id: string, data: unknown) {
    this.write(id, { data, dirty: true, deleted: false })
    this.emit()
  }
  remove(id: string) {
    if (!this.recs.has(id)) return
    this.write(id, { data: null, dirty: true, deleted: true })
    this.emit()
  }
  dirty(): [string, Rec][] {
    return [...this.recs].filter(([, r]) => r.dirty)
  }
  /** Nur als gesendet markieren, was sich seit dem Senden nicht geändert hat. */
  markClean(sent: [string, Rec][]) {
    for (const [id, r] of sent) if (this.recs.get(id) === r) this.write(id, { ...r, dirty: false })
    this.emit()
  }
  applyRemote(rows: Row[]) {
    let changed = false
    for (const row of rows) {
      const cur = this.recs.get(row.id)
      if (cur?.dirty) continue
      if (cur && cur.deleted === row.deleted && JSON.stringify(cur.data) === JSON.stringify(row.data)) continue
      this.write(row.id, { data: row.data, dirty: false, deleted: row.deleted })
      changed = true
    }
    if (changed) this.emit()
  }
  /** Übernimmt Einträge aus der Zeit vor dem Login, ohne Vorhandenes zu überschreiben. */
  adopt(other: Store) {
    for (const [id, r] of other.recs) if (!r.deleted && !this.recs.has(id)) this.write(id, { ...r, dirty: true })
    other.clear()
    this.emit()
  }
  clear() {
    for (const id of this.recs.keys()) this.storage.removeItem(this.prefix + id)
    this.recs.clear()
    this.storage.removeItem(this.cursorKey)
    this.emit()
  }
  private get cursorKey() {
    return `journal:${this.ns}:cursor`
  }
  get cursor() {
    return this.storage.getItem(this.cursorKey)
  }
  set cursor(v: string | null) {
    if (v) this.storage.setItem(this.cursorKey, v)
  }
}
