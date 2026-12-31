// Klein halten: Der Vorspann soll sofort beginnen, die App selbst lädt währenddessen.
import { watchIntro } from './lib/intro'
import { loadLang } from './lib/lang'
import { watchTheme } from './lib/theme'
import './styles.css'

watchTheme()
const words = loadLang().catch(() => {}) // ohne Wörterbuch bleibt es deutsch
void Promise.all([words, Promise.race([watchIntro(), new Promise((r) => setTimeout(r, 700))])]).then(() => import('./main'))

if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'))
