import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

interface AuthValue {
  user: User | null; loading: boolean; error: string | null
  signInWithGoogle: () => Promise<void>; signOut: () => Promise<void>
}
const Ctx = createContext<AuthValue | null>(null)
export const useAuth = () => { const v = useContext(Ctx); if (!v) throw new Error('AuthProvider missing'); return v }

function urlError(): string | null {
  const p = new URLSearchParams(window.location.search.slice(1) + '&' + window.location.hash.slice(1))
  return p.get('error_description') ?? p.get('error')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [error, setError] = useState<string | null>(urlError())

  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase.auth.getSession().then(({ data, error: e }) => {
      if (!alive) return
      if (e) setError(e.message)
      setUser(data.session?.user ?? null)
      setLoading(false)
    }).catch((e: Error) => { if (alive) { setError(e.message); setLoading(false) } })
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      setUser(session?.user ?? null)
      setLoading(false)
      if (session) setError(null)
    })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return
    setError(null)
    const { error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (e) setError(e.message)
  }, [])
  const signOut = useCallback(async () => {
    if (!supabase) return
    const { error: e } = await supabase.auth.signOut()
    if (e) setError(e.message)
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, error, signInWithGoogle, signOut }), [user, loading, error, signInWithGoogle, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
