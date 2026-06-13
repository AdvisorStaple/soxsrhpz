import { createContext } from 'react'
import type { LocaleMessages } from './zh-CN'

export type Locale = 'zh-CN' | 'en-US'

export interface I18nContextValue {
  locale: Locale
  setLocale: (l: Locale) => void
  t: (key: keyof LocaleMessages, params?: Record<string, string | number>) => string
}

export const I18nContext = createContext<I18nContextValue>({
  locale: 'zh-CN',
  setLocale: () => {},
  t: (key) => String(key)
})
