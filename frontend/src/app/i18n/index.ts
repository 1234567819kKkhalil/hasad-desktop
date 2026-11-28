import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import dayjs from 'dayjs'
import 'dayjs/locale/ar'
import ar from './ar'
import en from './en'

export type Lang = 'ar' | 'en'
const KEY = 'hasad.lang'

function initialLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export function applyDocumentLang(lang: Lang) {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  dayjs.locale(lang === 'ar' ? 'ar' : 'en')
}

const lang = initialLang()
applyDocumentLang(lang)

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: lang,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
})

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* ignore */
  }
  applyDocumentLang(l)
  void i18n.changeLanguage(l)
}

export default i18n
