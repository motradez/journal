import { parseHits } from './foods'
import type { Food } from './types'

/** EAN-13, EAN-8 oder UPC-A mit gültiger Prüfziffer; UPC-A wird auf 13 Stellen aufgefüllt wie bei Open Food Facts. */
export function validCode(text: string): string | null {
  const c = text.replace(/[\s-]/g, '')
  if (!/^(\d{8}|\d{12,13})$/.test(c)) return null
  const sum = [...c].reverse().reduce((s, d, i) => s + +d * (i % 2 ? 3 : 1), 0)
  return sum % 10 || !+c ? null : c.length === 12 ? `0${c}` : c
}

export type Lookup = { food: Food } | { food: null; name: string }
/** Nur die Nummer geht an Open Food Facts. Ohne Kalorien kommt höchstens der Name zurück. */
export async function lookupCode(code: string, signal?: AbortSignal): Promise<Lookup> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_de,brands,nutriments,serving_quantity`, { signal, referrerPolicy: 'no-referrer' })
  if (res.status === 404) return { food: null, name: '' }
  if (!res.ok) throw new Error(String(res.status))
  return readProduct((await res.json()).product, code)
}
export function readProduct(p: (Parameters<typeof parseHits>[0][number] & { serving_quantity?: unknown }) | undefined, code: string): Lookup {
  const [food] = parseHits(p ? [p] : [])
  if (!food) return { food: null, name: (p?.product_name_de || p?.product_name || '').trim() }
  const portion = Math.round(Number(p!.serving_quantity))
  return { food: { ...food, code, ...(portion >= 1 && portion <= 1000 ? { portion } : {}) } }
}

const TILE = 40
/**
 * Gleicht Helligkeit örtlich aus: Je Kachel wird die Mitte zwischen hell und dunkel zu 128.
 * Der Leser nimmt sonst eine Schwelle je Bildzeile; ein gemusterter Hintergrund oder Schatten
 * bringt ihn damit aus dem Tritt, bis hin zu falschen Nummern mit gültiger Prüfziffer.
 */
export function even(data: Uint8ClampedArray, w: number, h: number) {
  const cw = Math.ceil(w / TILE), ch = Math.ceil(h / TILE)
  const lo = new Uint8Array(cw * ch).fill(255), hi = new Uint8Array(cw * ch), gray = new Uint8Array(w * h)
  const tile = (x: number, y: number) => ((y / TILE) | 0) * cw + ((x / TILE) | 0)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const v = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8, c = tile(x, y)
    gray[i] = v
    if (v < lo[c]) lo[c] = v
    if (v > hi[c]) hi[c] = v
  }
  const mid = new Uint8Array(cw * ch)
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    let a = 255, b = 0
    for (let Y = Math.max(0, y - 1); Y <= Math.min(ch - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(cw - 1, x + 1); X++) {
      a = Math.min(a, lo[Y * cw + X])
      b = Math.max(b, hi[Y * cw + X])
    }
    mid[y * cw + x] = b - a < 40 ? 0 : (a + b) >> 1 // kaum Kontrast: leere Fläche
  }
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const m = mid[tile(x, y)]
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = m ? gray[i] - m + 128 : 255
    out[i * 4 + 3] = 255
  }
  return out
}

/** Der Leser lädt erst beim ersten Scannen, damit der Start der App nicht länger dauert. */
let reader: Promise<(img: ImageData) => Promise<string | null>> | null = null
export const loadReader = () => (reader ??= Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(async ([z, wasm]) => {
  await z.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) }, fireImmediately: true })
  return async (img: ImageData) => {
    const [hit] = await z.readBarcodes(new ImageData(even(img.data, img.width, img.height), img.width, img.height), { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1, binarizer: 'FixedThreshold' })
    return hit ? validCode(hit.text) : null
  }
}).catch((e) => { reader = null; throw e }))
