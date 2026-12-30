// Klein halten: Der Vorspann soll sofort beginnen, die App selbst lädt währenddessen.
import { watchIntro } from './lib/intro'
import { watchTheme } from './lib/theme'
import './styles.css'

watchTheme()
void Promise.race([watchIntro(), new Promise((r) => setTimeout(r, 700))]).then(() => import('./main'))

if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'))
