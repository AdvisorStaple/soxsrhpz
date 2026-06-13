import { useState, useCallback, useContext, type ReactNode } from 'react'
import { zhCN, type LocaleMessages } from './zh-CN'
import { enUS } from './en-US'
import { I18nContext, type Locale, type I18nContextValue } from './context'

export type { Locale, I18nContextValue }

const locales: Record<Locale, LocaleMessages> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

export function I18nProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = localStorage.getItem('locale') as Locale | null
    return saved && locales[saved] ? saved : 'zh-CN'
  })

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    localStorage.setItem('locale', l)
  }, [])

  const t = useCallback(
    (key: keyof LocaleMessages, params?: Record<string, string | number>): string => {
      let msg = locales[locale][key] ?? locales['zh-CN'][key] ?? String(key)
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          msg = msg.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
        }
      }
      return msg
    },
    [locale]
  )

  return <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
