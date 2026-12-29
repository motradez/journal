export type Theme = 'light' | 'dark' | 'auto'
const KEY = 'journal:theme'
const night = matchMedia('(prefers-color-scheme: dark)')

/** Gilt je Gerät. Das kleine Skript in index.html setzt dasselbe schon vor dem ersten Bild. */
export const getTheme = (): Theme => {
  const t = localStorage.getItem(KEY)
  return t === 'light' || t === 'dark' ? t : 'auto'
}
const apply = () => {
  const t = getTheme()
  const dark = t === 'dark' || (t === 'auto' && night.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#111315' : '#ffffff')
}
export const setTheme = (t: Theme) => {
  if (t === 'auto') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, t)
  apply()
}
export const watchTheme = () => {
  apply()
  night.addEventListener('change', apply)
  addEventListener('storage', (e) => e.key === KEY && apply())
}
