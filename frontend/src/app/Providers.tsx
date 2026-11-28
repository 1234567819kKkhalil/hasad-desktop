import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { App as AntApp, ConfigProvider } from 'antd'
import arEG from 'antd/locale/ar_EG'
import enUS from 'antd/locale/en_US'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { useTranslation } from 'react-i18next'
import { buildTheme } from './theme'
import { setLang, type Lang } from './i18n'
import { idbStorage } from '../core/offline/db'
import { setApiLang } from '../core/api/client'
import { setOnSynced, startSyncLoop } from '../core/offline/sync'
import { AuthProvider } from '../core/auth/AuthContext'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24 * 7,
      retry: (count, err) => count < 1 && !(err as { response?: unknown }).response,
      refetchOnWindowFocus: false,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'always' },
  },
})

const persister = createAsyncStoragePersister({ storage: idbStorage, key: 'hasad.cache', throttleTime: 2000 })

setOnSynced(() => void queryClient.invalidateQueries())
startSyncLoop()

type Mode = 'light' | 'dark'
interface Prefs {
  mode: Mode
  setMode: (m: Mode) => void
  lang: Lang
  changeLang: (l: Lang) => void
}
const PrefsCtx = createContext<Prefs | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs() {
  const v = useContext(PrefsCtx)
  if (!v) throw new Error('usePrefs outside provider')
  return v
}

function initialMode(): Mode {
  try {
    const m = localStorage.getItem('hasad.mode')
    if (m === 'dark' || m === 'light') return m
  } catch {
    /* ignore */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const FONT = "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif"

export function Providers({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const lang = (i18n.language === 'en' ? 'en' : 'ar') as Lang
  const [mode, setModeState] = useState<Mode>(initialMode)

  useEffect(() => {
    document.documentElement.dataset.theme = mode
    try {
      localStorage.setItem('hasad.mode', mode)
    } catch {
      /* ignore */
    }
  }, [mode])

  useEffect(() => setApiLang(lang), [lang])

  const prefs = useMemo<Prefs>(
    () => ({ mode, setMode: setModeState, lang, changeLang: (l) => setLang(l) }),
    [mode, lang],
  )
  const theme = useMemo(() => buildTheme(mode, FONT), [mode])

  return (
    <PrefsCtx.Provider value={prefs}>
      <ConfigProvider direction={lang === 'ar' ? 'rtl' : 'ltr'} locale={lang === 'ar' ? arEG : enUS} theme={theme}>
        <AntApp>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 30, buster: 'v1' }}
          >
            <AuthProvider>{children}</AuthProvider>
          </PersistQueryClientProvider>
        </AntApp>
      </ConfigProvider>
    </PrefsCtx.Provider>
  )
}
