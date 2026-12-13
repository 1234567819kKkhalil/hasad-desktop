import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from '../api/client'
import type { Action, AuthUser, Section } from '../types'

const USER_KEY = 'hasad.user'

interface AuthState {
  user: AuthUser | null
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  can: (section: Section, action?: Action) => boolean
  refreshMe: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw && tokenStore.get() ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function saveUser(u: AuthUser | null) {
  try {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u))
    else localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadUser)

  const logout = useCallback(() => {
    tokenStore.set(null)
    saveUser(null)
    setUser(null)
  }, [])

  useEffect(() => setUnauthorizedHandler(logout), [logout])

  const refreshMe = useCallback(async () => {
    if (!tokenStore.get() || !navigator.onLine) return
    try {
      const { data } = await api.get<AuthUser>('/auth/me')
      saveUser(data)
      setUser(data)
      // تجديد التوكن عشان الجلسة ما تنتهي أثناء الشغل
      const r = await api.post<{ accessToken: string }>('/auth/refresh')
      tokenStore.set(r.data.accessToken)
    } catch {
      /* 401 handled by interceptor; network errors ignored (offline) */
    }
  }, [])

  useEffect(() => {
    void refreshMe()
    const id = setInterval(() => void refreshMe(), 30 * 60_000)
    return () => clearInterval(id)
  }, [refreshMe])

  const login = useCallback(async (username: string, password: string) => {
    const { data } = await api.post<{ accessToken: string; user: AuthUser }>('/auth/login', { username, password })
    tokenStore.set(data.accessToken)
    saveUser(data.user)
    setUser(data.user)
  }, [])

  const can = useCallback(
    (section: Section, action: Action = 'view') => {
      if (!user) return false
      if (user.isAdmin) return true
      const acts = (user.permissions?.[section] ?? []) as string[]
      // export = أي نوع تصدير (Excel أو PDF/Word). الصلاحية القديمة "export" بتعطي الاثنين
      if (action === 'export') return acts.includes('excel') || acts.includes('pdf') || acts.includes('export')
      if (action === 'excel' || action === 'pdf') return acts.includes(action) || acts.includes('export')
      return acts.includes(action)
    },
    [user],
  )

  const value = useMemo(() => ({ user, login, logout, can, refreshMe }), [user, login, logout, can, refreshMe])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside provider')
  return v
}
