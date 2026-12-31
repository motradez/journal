import type { Food } from './types'
import { tr } from './lang'

/** Übliche Grundnahrungsmittel; gerundete Richtwerte je 100 g, `portion` in Gramm. */
const T = `Apfel|52|0.3|11.5|150
Banane|89|1.1|20|120
Birne|57|0.4|12.4|150
Orange|47|0.9|9.5|150
Erdbeeren|32|0.7|5.7|150
Heidelbeeren|57|0.7|12|100
Himbeeren|45|1.2|5.5|100
Weintrauben|69|0.7|16.5|125
Kiwi|61|1.1|11.7|75
Mango|60|0.8|13.4|150
Avocado|160|2|1.9|100
Tomate|18|0.9|2.7|100
Gurke|15|0.7|2.2|100
Paprika rot|31|1|4.6|150
Karotte|41|0.9|7|80
Brokkoli|34|2.8|4|200
Spinat|23|2.9|1.4|150
Zucchini|17|1.2|2.1|200
Champignons|22|3.1|2.3|100
Kartoffeln, gekocht|80|2|17|200
Süßkartoffel, gegart|90|2|17.5|200
Reis, gekocht|130|2.7|28|180
Reis, roh|355|7|78|70
Nudeln, gekocht|155|5.5|30|220
Nudeln, roh|355|12.5|71|100
Haferflocken|370|13.5|59|60
Vollkornbrot|215|7|39|50
Weißbrot / Toast|265|8.5|49|30
Brötchen|275|9|55|60
Linsen, gekocht|116|9|16|200
Kichererbsen, gekocht|140|8|19|150
Kidneybohnen, gekocht|125|8.5|16|150
Tofu natur|130|14|2|125
Hähnchenbrust, roh|106|23.5|0|150
Hähnchenbrust, gebraten|165|31|0|130
Rinderhackfleisch, roh|225|19|0|125
Rindersteak, roh|130|22|0|200
Lachs, roh|205|20|0|125
Thunfisch, eigener Saft|110|25|0|130
Garnelen|85|19|0.5|100
Kochschinken|110|20|1|30
Ei|143|12.6|0.7|60
Magerquark|67|12|4|250
Skyr natur|63|11|4|150
Naturjoghurt 3,5 %|64|3.8|4.5|150
Griechischer Joghurt|115|5|4|150
Milch 1,5 %|47|3.4|4.9|200
Milch 3,5 %|65|3.4|4.8|200
Haferdrink|45|0.8|7|200
Hüttenkäse|98|12|3|200
Gouda|355|24|0|30
Mozzarella|250|18|1.5|125
Parmesan|400|35|0|20
Butter|740|0.7|0.7|10
Olivenöl|884|0|0|10
Mandeln|600|21|5.7|30
Walnüsse|690|15|7|30
Erdnussmus|610|26|13|20
Whey-Proteinpulver|385|78|7|30
Honig|320|0.3|80|15
Zartbitterschokolade 70 %|580|8|35|25
Vollmilchschokolade|535|7|58|25
Kaffee schwarz|2|0.2|0|200
Orangensaft|44|0.7|9.5|200
Cola|42|0|10.6|330
Pizza Margherita|240|10|30|350`

export const BASICS: Food[] = T.split('\n').map((l) => {
  const [name, kcal, protein, carbs, portion] = l.split('|')
  return { name: tr(name), kcal: +kcal, protein: +protein, carbs: +carbs, portion: +portion }
})

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss')
export const matches = (f: Food, q: string) => fold(q).split(/\s+/).filter(Boolean).every((w) => fold(`${f.name} ${f.brand ?? ''}`).includes(w))

type Hit = { product_name?: string; product_name_de?: string; brands?: string[] | string; nutriments?: Record<string, unknown> }

/** Produkte ohne Namen oder ohne plausible Kalorien fliegen raus. */
export function parseHits(hits: Hit[]): Food[] {
  const seen = new Set<string>()
  return hits.flatMap((h) => {
    const n = h.nutriments ?? {}
    const g = (k: string) => (n[k] == null || n[k] === '' ? null : Number(n[k]))
    const name = (h.product_name_de || h.product_name || '').trim()
    const kj = g('energy_100g')
    const kcal = g('energy-kcal_100g') ?? (kj === null ? null : kj / 4.184)
    if (!name || kcal === null || !(kcal >= 0 && kcal <= 950)) return []
    const raw = Array.isArray(h.brands) ? h.brands[0] : h.brands?.split(',')[0]
    const brand = raw?.replace(/^[a-z]{2}:/, '').trim() || undefined
    const k = fold(`${name}|${brand}|${Math.round(kcal)}`)
    if (seen.has(k)) return []
    seen.add(k)
    const r = (x: number | null) => Math.round((x ?? 0) * 10) / 10
    return [{ name, brand, kcal: Math.round(kcal), protein: r(g('proteins_100g')), carbs: r(g('carbohydrates_100g')) }]
  })
}

export async function searchProducts(q: string, signal: AbortSignal): Promise<Food[]> {
  const p = new URLSearchParams({ q, page_size: '30', langs: 'de', fields: 'product_name,product_name_de,brands,nutriments' })
  const res = await fetch(`https://search.openfoodfacts.org/search?${p}`, { signal, referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(String(res.status))
  return parseHits((await res.json()).hits ?? [])
}
