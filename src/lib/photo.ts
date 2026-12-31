export const MAX = 480_000 // Zeichen; die Datenbank nimmt höchstens 500.000
/** Kantenlängen, die nicht größer als `limit` sind und das Seitenverhältnis behalten. */
export const fit = (w: number, h: number, limit: number): [number, number] => {
  const k = Math.min(1, limit / Math.max(w, h))
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]
}

async function open<T>(file: Blob, use: (img: HTMLImageElement) => T): Promise<T> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (!img.naturalWidth) throw new Error('leer')
    return use(img)
  } finally {
    URL.revokeObjectURL(url)
  }
}
function draw(w: number, h: number, quality: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, w, h)
  paint(c)
  return canvas.toDataURL('image/jpeg', quality)
}

/** Verkleinert ein Foto und zeichnet es neu. Dabei fallen Aufnahmeort und andere Zusatzdaten weg. */
export const shrink = (file: Blob, max = MAX) => open(file, (img) => {
  for (const [limit, quality] of [[1440, 0.82], [1280, 0.72], [1080, 0.65], [800, 0.55]]) {
    const [w, h] = fit(img.naturalWidth, img.naturalHeight, limit)
    const out = draw(w, h, quality, (c) => c.drawImage(img, 0, 0, w, h))
    if (out.startsWith('data:image/jpeg') && out.length <= max) return out
  }
  throw new Error('zu groß')
})

/** Quadratischer Ausschnitt aus der Mitte fürs Profilbild. */
export const shrinkFace = (file: Blob) => open(file, (img) => {
  const { naturalWidth: w, naturalHeight: h } = img, s = Math.min(w, h)
  for (const quality of [0.82, 0.6, 0.4]) {
    const out = draw(240, 240, quality, (c) => c.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 240, 240))
    if (out.startsWith('data:image/jpeg') && out.length <= 58_000) return out
  }
  throw new Error('zu groß')
})
