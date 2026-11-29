import { groupIntoBundles } from '@/data/backup'
import {
  ensureDirectoryPermission,
  listDirectoryNames,
  renameProjectDirectory,
  sanitizeDirectoryName,
  uniqueDirectoryName,
  writeProjectBundle,
  writeProjectBundleToDirectory,
  type DirectoryHandleLike,
} from '@/data/directory'
import type { LedgerState } from './store'

/** 目录同步状态 */
export interface DirectorySyncStatus {
  kind: 'saved' | 'permission' | 'error'
  message?: string
}

export interface DirectorySyncOptions {
  root: DirectoryHandleLike
  state: LedgerState
  /** 记录工程实际使用的目录名 */
  setProjectDirectoryName: (projectId: string, directoryName: string) => void
  /** 等待目录名写回持久层 */
  flush: () => Promise<void>
  onStatus?: (status: DirectorySyncStatus) => void
}

/**
 * 把当前状态同步到项目根目录。
 *
 * 每个工程对应根目录下的一个子目录，目录内写入 project.json。
 * 未绑定目录名的工程会按工程名生成目录；工程改名时同步重命名目录。
 */
export async function syncDirectory(options: DirectorySyncOptions): Promise<void> {
  const { root, state, setProjectDirectoryName, flush, onStatus } = options

  if (!(await ensureDirectoryPermission(root, false))) {
    onStatus?.({ kind: 'permission' })
    return
  }

  try {
    const bundles = groupIntoBundles(state)
    // 根目录自身也可能是工程目录；生成子目录名时避开根目录名。
    let names = [...(await listDirectoryNames(root)), root.name]

    for (const bundle of bundles) {
      const base = sanitizeDirectoryName(bundle.project.name)
      let directoryName = bundle.project.directoryName

      if (!directoryName) {
        directoryName = uniqueDirectoryName(base, names)
        names.push(directoryName)
        setProjectDirectoryName(bundle.project.id, directoryName)
      } else if (directoryName !== base && !directoryName.startsWith(`${base}-`)) {
        // 工程改名：目录名不再以新工程名为前缀时同步重命名。
        const oldName = directoryName
        directoryName = await renameProjectDirectory(root, oldName, bundle, base)
        names = names.filter((name) => name !== oldName)
        names.push(directoryName)
        setProjectDirectoryName(bundle.project.id, directoryName)
      }

      bundle.project = { ...bundle.project, directoryName }
      if (directoryName === root.name) {
        // 根目录本身是工程目录时直接写入根目录。
        await writeProjectBundleToDirectory(root, bundle)
      } else {
        await writeProjectBundle(root, directoryName, bundle)
      }
    }

    await flush()
    onStatus?.({ kind: 'saved' })
  } catch (error) {
    onStatus?.({
      kind: 'error',
      message: error instanceof Error ? error.message : '写入项目目录失败',
    })
  }
}
