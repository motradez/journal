/** Ganz oben bleibt alles scharf, beim Scrollen übernimmt die Unschärfe von iOS (siehe .top-edge in styles.css). */
export function watchTopEdge() {
  const root = document.documentElement
  const check = () => {
    // Zwei Schwellen, damit es an der Grenze nicht flackert.
    if (scrollY > 12) root.dataset.scrolled = ''
    else if (scrollY <= 4) delete root.dataset.scrolled
  }
  addEventListener('scroll', check, { passive: true })
  check()
}
