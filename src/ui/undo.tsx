import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useStore } from '../lib/data'
import { UndoIcon } from './icons'
import { SPRING } from './motion'
import { tr } from '../lib/lang'

type Offer = { id: number; text: string; back: () => void }
const TIME = 7000
let show: (o: Offer) => void = () => {}
let next = 0
export const offerUndo = (text: string, back: () => void) => show({ id: ++next, text, back })

/** Löscht einen Datensatz und bietet an, ihn zurückzuholen. */
export function useRemove() {
  const store = useStore()
  return useCallback((id: string, text: string, alsoBack?: () => void) => {
    const data = store.get(id)
    store.remove(id)
    offerUndo(text, () => {
      store.set(id, data)
      alsoBack?.()
    })
  }, [store])
}

export function UndoToast() {
  const [offer, setOffer] = useState<Offer | null>(null)
  const [done, setDone] = useState(false)
  useEffect(() => {
    show = (o) => {
      setDone(false)
      setOffer(o)
    }
    return () => { show = () => {} }
  }, [])
  useEffect(() => {
    if (!offer) return
    const t = setTimeout(() => setOffer(null), done ? 900 : TIME)
    return () => clearTimeout(t)
  }, [offer, done])
  return (
    <div className="toasts" role="status">
      <AnimatePresence mode="popLayout">
        {offer && (
          <motion.div key={offer.id} className="toast" initial={{ y: 60, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 60, opacity: 0, scale: 0.94 }} transition={SPRING}>
            <span className="ellipsis">{done ? tr('Wieder da') : offer.text}</span>
            <button disabled={done} onClick={() => { offer.back(); setDone(true) }}>
              <motion.span animate={{ rotate: done ? -360 : 0 }} transition={{ type: 'spring', bounce: 0.25, duration: 0.7 }}><UndoIcon /></motion.span>
              {tr('Rückgängig')}
            </button>
            {!done && <i style={{ animationDuration: `${TIME}ms` }} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
