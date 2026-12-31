import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Schreibt sw.js mit der Liste aller Dateien dieser Version und lässt den Browser die App schon während des Vorspanns laden. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => Object.values(bundle ?? {}).flatMap((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith('/src/main.tsx')
      ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f.fileName}` }, injectTo: 'head' as const }] : []),
  },
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const page = bundle['index.html']
      if (page?.type !== 'asset') throw new Error('index.html fehlt')
      const names = Object.keys(bundle).filter((n) => n.startsWith('assets/')).sort()
      const media = names.filter((n) => /\.(mp4|jpg|wasm)$/.test(n))
      const files = [...names.filter((n) => !media.includes(n)), 'manifest.webmanifest', 'icon.svg', 'icon-180.png']
      const list = (l: string[]) => l.map((n) => `'./${n}'`).join(', ')
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__PAGE__', createHash('sha256').update(page.source).digest('hex'))
        .replace("'__FILES__'", list(files)).replace("'__MEDIA__'", list(media))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  },
})

export default defineConfig({ base: './', plugins: [react(), offline()] })
