import { db, type LedgerDb } from './db'
import type { DirectoryHandleLike } from './directory'
import { isThemeId, type ThemePreference } from '@/domain/theme'

/** 项目根目录句柄在设置表中的键名 */
const ROOT_DIRECTORY_KEY = 'root-directory'

/** 主题偏好在设置表中的键名 */
const THEME_KEY = 'theme-preference'

/** 读取已保存的项目根目录句柄 */
export async function loadRootDirectory(
  database: LedgerDb = db,
): Promise<DirectoryHandleLike | null> {
  const row = await database.settings.get(ROOT_DIRECTORY_KEY)
  return (row?.value as DirectoryHandleLike | undefined) ?? null
}

/** 保存或清除项目根目录句柄 */
export async function saveRootDirectory(
  handle: DirectoryHandleLike | null,
  database: LedgerDb = db,
): Promise<void> {
  if (handle) {
    await database.settings.put({ key: ROOT_DIRECTORY_KEY, value: handle })
  } else {
    await database.settings.delete(ROOT_DIRECTORY_KEY)
  }
}

/**
 * 读取已保存的主题偏好。
 *
 * 未保存过或读到的值非法时回退为「跟随系统」，避免脏数据导致界面无法启动。
 */
export async function loadThemePreference(database: LedgerDb = db): Promise<ThemePreference> {
  const row = await database.settings.get(THEME_KEY)
  const value = row?.value
  if (value === 'system' || isThemeId(value)) return value
  return 'system'
}

/** 保存主题偏好 */
export async function saveThemePreference(
  preference: ThemePreference,
  database: LedgerDb = db,
): Promise<void> {
  await database.settings.put({ key: THEME_KEY, value: preference })
}
