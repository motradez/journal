import type { Row, Store } from './store'

export type Remote = {
  pull(since: string | null): Promise<Row[]>
  push(rows: Row[]): Promise<void>
}
export type SyncState = 'idle' | 'busy' | 'error'

/** Überlappung fängt Zeilen ab, die beim letzten Abruf gerade geschrieben wurden. */
const OVERLAP_MS = 10_000

export class Sync {
  state: SyncState = 'idle'
  private running: Promise<void> | null = null
  private again = false

  constructor(
    private store: Store,
    private remote: Remote,
    private onState: (s: SyncState) => void = () => {},
    private afterPull: () => void = () => {},
  ) {}

  /** Läuft nie doppelt; ein Aufruf währenddessen hängt eine weitere Runde an. */
  run(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = this.loop().finally(() => (this.running = null))
    return this.running
  }
  private set(s: SyncState) {
    this.state = s
    this.onState(s)
  }
  private async loop() {
    this.set('busy')
    try {
      do {
        this.again = false
        const rows = await this.remote.pull(this.store.cursor)
        this.store.applyRemote(rows)
        const last = rows.reduce((m, r) => Math.max(m, Date.parse(r.updated_at ?? '') || 0), 0)
        if (last) this.store.cursor = new Date(last - OVERLAP_MS).toISOString()
        this.afterPull()
        const dirty = this.store.dirty()
        for (let i = 0; i < dirty.length; i += 200) {
          const part = dirty.slice(i, i + 200)
          await this.remote.push(part.map(([id, r]) => ({ id, data: r.data, deleted: r.deleted })))
          this.store.markClean(part)
        }
      } while (this.again)
      this.set('idle')
    } catch (e) {
      console.warn('Sync fehlgeschlagen', e)
      this.set('error')
    }
  }
}
