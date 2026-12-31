export const MAX = 480_000 // Zeichen; die Datenbank nimmt höchstens 500.000
/** Kantenlängen, die nicht größer als `limit` sind und das Seitenverhältnis behalten. */
export const fit = (w: number, h: number, limit: number): [number, number] => {
  const k = Math.min(1, limit / Math.max(w, h))
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]
}

/** Verkleinert ein Foto und zeichnet es neu. Dabei fallen Aufnahmeort und andere Zusatzdaten weg. */
export async function shrink(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (!img.naturalWidth) throw new Error('leer')
    const canvas = document.createElement('canvas')
    for (const [limit, quality] of [[1440, 0.82], [1280, 0.72], [1080, 0.65], [800, 0.55]]) {
      const [w, h] = fit(img.naturalWidth, img.naturalHeight, limit)
      canvas.width = w
      canvas.height = h
      const c = canvas.getContext('2d')!
      c.fillStyle = '#fff'
      c.fillRect(0, 0, w, h)
      c.drawImage(img, 0, 0, w, h)
      const out = canvas.toDataURL('image/jpeg', quality)
      if (out.startsWith('data:image/jpeg') && out.length <= MAX) return out
    }
    throw new Error('zu groß')
  } finally {
    URL.revokeObjectURL(url)
  }
}
