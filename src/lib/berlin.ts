// Beiträge gibt es sonntags von 15 Uhr bis Mitternacht, immer nach Berliner Uhr, egal wo das Gerät ist.
const F = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
/** Berliner Uhrzeit, als wäre sie UTC. */
const wall = (t: number) => {
  const p = Object.fromEntries(F.formatToParts(t).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}
const real = (w: number) => w - (wall(w) - w)

export type Window = { open: boolean; at: number }
/** open: gerade offen, at ist dann das Ende. Sonst ist at der nächste Beginn. */
export function postWindow(now: number): Window {
  const w = new Date(wall(now))
  const day = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + ((7 - w.getUTCDay()) % 7))
  const start = real(day + 15 * 3600e3)
  return now < start ? { open: false, at: start } : { open: true, at: real(day + 24 * 3600e3) }
}
