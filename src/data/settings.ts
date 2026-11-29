import { db, type LedgerDb } from './db'
import type { DirectoryHandleLike } from './directory'

/** 项目根目录句柄在设置表中的键名 */
const ROOT_DIRECTORY_KEY = 'root-directory'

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
