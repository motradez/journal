export type Lang = 'de' | 'en'
const KEY = 'journal:lang'
const read = (): Lang => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'de' } catch { return 'de' } }

/** Gilt je Gerät wie die Darstellung. Steht fest, bis die Seite neu lädt. */
export const lang = read()
export const LOCALE = lang === 'en' ? 'en-GB' : 'de-DE'
let words: Record<string, string> = {}

/** Muss fertig sein, bevor main geladen wird: Viele Texte stehen in Konstanten. */
export async function loadLang() {
  if (lang === 'de') return
  document.documentElement.lang = lang
  words = (await import('./en')).default
}
/** Der deutsche Text ist zugleich der Schlüssel, {0} steht für den ersten Wert. */
export const tr = (de: string, ...values: unknown[]) =>
  (words[de] ?? de).replace(/\{(\d)\}/g, (_, i) => String(values[+i]))

export function setLang(l: Lang) {
  if (l === lang) return
  if (l === 'de') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, l)
  sessionStorage.setItem('journal:quiet', '1') // Neu laden, aber ohne Vorspann, siehe index.html
  location.reload()
}
