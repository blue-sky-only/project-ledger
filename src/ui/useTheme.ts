import { useCallback, useEffect, useState } from 'react'
import { loadThemePreference, saveThemePreference } from '@/data/settings'
import { resolveTheme, type ThemePreference } from '@/domain/theme'
import { applyTheme } from './theme'

/**
 * 首屏镜像的键名，与 index.html 的内联脚本约定一致。
 *
 * `ledger-theme` 存已解析的具体主题标识，供样式加载前还原；
 * `ledger-theme-preference` 存用户原始偏好（含「跟随系统」），供应用启动后读取。
 */
const MIRROR_KEY = 'ledger-theme'
const PREFERENCE_KEY = 'ledger-theme-preference'

/** 读取系统是否偏好深色外观 */
function systemPrefersDark(): boolean {
  if (typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 读取本地存储中的主题偏好 */
function readLocalPreference(): ThemePreference | null {
  try {
    const value = localStorage.getItem(PREFERENCE_KEY)
    if (value === 'system') return 'system'
    if (value && (value === 'xuanzhi' || value === 'zhuqing' || value === 'qinghui'
      || value === 'zhuyin' || value === 'ouhe' || value === 'yemo')) {
      return value
    }
    return null
  } catch {
    return null
  }
}

/**
 * 同步写入本地镜像。
 *
 * 主题切换必须同步落盘：设置表的写入是异步的，刷新可能中止尚未提交的写入，
 * 若只依赖设置表，用户切换主题后立刻刷新就会退回旧主题。
 */
function writeLocal(preference: ThemePreference, resolved: string): void {
  try {
    localStorage.setItem(PREFERENCE_KEY, preference)
    localStorage.setItem(MIRROR_KEY, resolved)
  } catch {
    /* 隐私模式下不可写时忽略，主题仍会在当前会话生效 */
  }
}

/**
 * 主题偏好管理。
 *
 * 权威值存在 IndexedDB 的设置表中；`localStorage` 保存同一份偏好的同步副本，
 * 供页面样式加载前还原，避免刷新时闪一下默认纸色。
 */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>('system')

  // 读取已保存的偏好并应用。本地副本优先于设置表，避免异步写入被刷新中止后读到旧值。
  useEffect(() => {
    let cancelled = false

    void (async () => {
      const local = readLocalPreference()
      const stored = local ?? (await loadThemePreference())
      if (cancelled) return

      setPreference(stored)
      const resolved = resolveTheme(stored, systemPrefersDark())
      applyTheme(resolved)
      writeLocal(stored, resolved)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  // 跟随系统时，系统外观变化要实时反映到界面上
  useEffect(() => {
    if (preference !== 'system') return
    if (typeof window.matchMedia !== 'function') return

    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => {
      const resolved = resolveTheme('system', query.matches)
      applyTheme(resolved)
      writeLocal('system', resolved)
    }
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [preference])

  /** 切换主题偏好并持久化 */
  const changeTheme = useCallback((next: ThemePreference) => {
    setPreference(next)
    const resolved = resolveTheme(next, systemPrefersDark())
    applyTheme(resolved)
    writeLocal(next, resolved)
    void saveThemePreference(next)
  }, [])

  return { preference, changeTheme }
}
