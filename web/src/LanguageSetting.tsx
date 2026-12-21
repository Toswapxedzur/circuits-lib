import { useSyncExternalStore } from 'react'
import { ChevronDown, Languages } from 'lucide-react'
import { chooseLanguage, language, selection, subscribeLanguage, t, type Preference } from './i18n'
import './language.css'

export function LanguageSetting() {
  const value = useSyncExternalStore(subscribeLanguage, selection)
  const current = useSyncExternalStore(subscribeLanguage, language)
  const title = t('Language', '语言')
  const name = current === 'en' ? 'English' : '简体中文'
  const automatic = t('Automatic', '自动')
  return (
    <label className="language-setting" title={title + ' · ' + name}>
      <Languages aria-hidden="true" />
      <span>{name}</span>
      <ChevronDown aria-hidden="true" />
      <select aria-label={title} value={value} onChange={(e) => chooseLanguage(e.target.value as Preference)}>
        <option value="auto">
          {automatic}
          {value === 'auto' ? ' · ' + name : ''}
        </option>
        <option lang="en" value="en">
          English
        </option>
        <option lang="zh-CN" value="zh-CN">
          简体中文
        </option>
      </select>
    </label>
  )
}
