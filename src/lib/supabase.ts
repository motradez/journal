import { createClient } from '@supabase/supabase-js'
import type { Row } from './store'
import type { Remote } from './sync'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** null, solange keine Datenbank verbunden ist: die App läuft dann nur lokal. */
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

const PAGE = 1000

export const remoteFor = (userId: string): Remote => ({
  async pull(since) {
    const out: Row[] = []
    for (let from = 0; ; from += PAGE) {
      let q = supabase!.from('records').select('id,data,deleted,updated_at').eq('user_id', userId)
      if (since) q = q.gte('updated_at', since)
      const { data, error } = await q.order('updated_at').order('id').range(from, from + PAGE - 1)
      if (error) throw error
      out.push(...(data as Row[]))
      if (data.length < PAGE) return out
    }
  },
  async push(rows) {
    const { error } = await supabase!
      .from('records')
      .upsert(rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,id' })
    if (error) throw error
  },
})
