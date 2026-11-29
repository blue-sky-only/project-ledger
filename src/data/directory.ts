import { parseProjectFile, serializeProjectFile, type ProjectBundle } from './backup'

/** 每个工程目录内的数据文件名 */
export const PROJECT_FILE_NAME = 'project.json'

/** 可写入的文件句柄 */
export interface WritableLike {
  write(data: string | Blob | BufferSource): Promise<void>
  close(): Promise<void>
}

/** 文件句柄的最小接口，便于测试中用内存实现替换 */
export interface FileHandleLike {
  kind: 'file'
  name: string
  getFile(): Promise<File>
  createWritable(): Promise<WritableLike>
}

/** 目录句柄的最小接口，对应 File System Access API */
export interface DirectoryHandleLike {
  kind: 'directory'
  name: string
  values(): AsyncIterableIterator<DirectoryHandleLike | FileHandleLike>
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>
  queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
}

/** 扫描根目录的结果 */
export interface DirectoryScanResult {
  bundles: ProjectBundle[]
  errors: string[]
}

const INVALID_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * 根据工程名生成安全的目录名。
 *
 * 替换 Windows / macOS 不允许的字符，去除首尾空白与末尾的点，
 * 空名称使用「未命名工程」，并限制长度。
 */
export function sanitizeDirectoryName(name: string): string {
  const cleaned = name
    .replace(INVALID_CHARS, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 60)

  if (!cleaned) return '未命名工程'
  if (RESERVED_NAMES.test(cleaned)) return `${cleaned}-项目`
  return cleaned
}

/** 在已有目录名中生成唯一名称，重名追加 -2、-3，忽略大小写 */
export function uniqueDirectoryName(base: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((name) => name.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base

  let index = 2
  while (taken.has(`${base}-${index}`.toLowerCase())) index += 1
  return `${base}-${index}`
}

/** 列出根目录下的一级子目录名 */
export async function listDirectoryNames(root: DirectoryHandleLike): Promise<string[]> {
  const names: string[] = []
  for await (const entry of root.values()) {
    if (entry.kind === 'directory') names.push(entry.name)
  }
  return names
}

/** 把单个工程写入指定目录 */
export async function writeProjectBundleToDirectory(
  directory: DirectoryHandleLike,
  bundle: ProjectBundle,
): Promise<void> {
  const file = await directory.getFileHandle(PROJECT_FILE_NAME, { create: true })
  const writable = await file.createWritable()
  await writable.write(serializeProjectFile(bundle))
  await writable.close()
}

/** 在根目录下创建或复用工程子目录，并写入工程文件 */
export async function writeProjectBundle(
  root: DirectoryHandleLike,
  directoryName: string,
  bundle: ProjectBundle,
): Promise<void> {
  const directory = await root.getDirectoryHandle(directoryName, { create: true })
  await writeProjectBundleToDirectory(directory, bundle)
}

/** 读取目录中的工程文件；目录不是工程目录时返回 null */
export async function readProjectBundle(
  directory: DirectoryHandleLike,
): Promise<ProjectBundle | null> {
  let file: FileHandleLike
  try {
    file = await directory.getFileHandle(PROJECT_FILE_NAME)
  } catch {
    return null
  }

  const content = await (await file.getFile()).text()
  return parseProjectFile(content)
}

/**
 * 扫描根目录下的全部工程子目录。
 *
 * 根目录本身包含 project.json 时按单个工程目录处理。
 * 损坏的工程文件不会中断扫描，错误会收集在 errors 中。
 */
export async function scanProjectBundles(
  root: DirectoryHandleLike,
): Promise<DirectoryScanResult> {
  const errors: string[] = []

  try {
    const self = await readProjectBundle(root)
    if (self) {
      self.project = { ...self.project, directoryName: root.name }
      return { bundles: [self], errors }
    }
  } catch (error) {
    errors.push(`根目录：${errorMessage(error)}`)
  }

  const bundles: ProjectBundle[] = []
  for await (const entry of root.values()) {
    if (entry.kind !== 'directory') continue

    try {
      const bundle = await readProjectBundle(entry)
      if (bundle) {
        // 记录目录名，导入后继续写入同一目录。
        bundle.project = { ...bundle.project, directoryName: entry.name }
        bundles.push(bundle)
      }
    } catch (error) {
      errors.push(`${entry.name}：${errorMessage(error)}`)
    }
  }

  return { bundles, errors }
}

/**
 * 重命名工程目录：写入新目录后删除旧目录。
 *
 * 目标名称冲突时自动追加序号，返回实际使用的目录名。
 */
export async function renameProjectDirectory(
  root: DirectoryHandleLike,
  oldName: string,
  bundle: ProjectBundle,
  desiredName: string,
): Promise<string> {
  const existing = await listDirectoryNames(root)
  const target = uniqueDirectoryName(
    sanitizeDirectoryName(desiredName),
    existing.filter((name) => name !== oldName),
  )

  await writeProjectBundle(root, target, bundle)

  if (target !== oldName && existing.includes(oldName)) {
    await root.removeEntry(oldName, { recursive: true })
  }

  return target
}

/**
 * 检查目录读写权限。
 *
 * request 为 true 时会在需要时请求授权，但必须由用户手势触发。
 */
export async function ensureDirectoryPermission(
  handle: DirectoryHandleLike,
  request: boolean,
): Promise<boolean> {
  if (handle.queryPermission) {
    const status = await handle.queryPermission({ mode: 'readwrite' })
    if (status === 'granted') return true
    if (!request) return false
  } else if (!request) {
    return false
  }

  if (request && handle.requestPermission) {
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted'
  }

  return false
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite'
    id?: string
  }) => Promise<FileSystemDirectoryHandle>
}

/** 当前浏览器是否支持目录选择 */
export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function'
  )
}

/** 打开系统目录选择器；不支持或用户取消时返回 null */
export async function pickRootDirectory(): Promise<DirectoryHandleLike | null> {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker
  if (!picker) return null

  try {
    const handle = await picker({ mode: 'readwrite', id: 'project-ledger-root' })
    return handle as unknown as DirectoryHandleLike
  } catch {
    return null
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '读取失败'
}
