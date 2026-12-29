import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchTheme } from './lib/theme'
import { watchTopEdge } from './lib/topEdge'
import './styles.css'

watchTheme()
watchTopEdge()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js')
