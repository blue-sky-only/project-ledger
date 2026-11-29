import { parseProjectFile, type ProjectBundle } from './backup'

/** 浏览器文件夹选择得到的文件，带相对路径 */
export interface FolderFileLike {
  name: string
  webkitRelativePath?: string
  text(): Promise<string>
}

export interface FolderImportResult {
  bundles: ProjectBundle[]
  errors: string[]
}

/**
 * 判断文件是否位于工程目录的一级或二级 position。
 *
 * 选择项目根目录时路径为「根目录/工程/project.json」；
 * 直接选择单个工程目录时为「工程/project.json」。
 */
export function projectFileDirectory(path: string): string | null {
  const parts = path.split('/').filter(Boolean)
  if (parts[parts.length - 1] !== 'project.json') return null
  if (parts.length === 2) return parts[0] ?? null
  if (parts.length === 3) return parts[1] ?? null
  return null
}

/**
 * 从文件夹选择的文件列表解析工程。
 *
 * 只读取根目录下一级工程子目录中的 project.json，
 * 损坏的文件记录到 errors，不中断其他工程。
 */
export async function parseProjectFolder(
  files: readonly FolderFileLike[],
): Promise<FolderImportResult> {
  const bundles: ProjectBundle[] = []
  const errors: string[] = []

  for (const file of files) {
    const path = file.webkitRelativePath || file.name
    const directoryName = projectFileDirectory(path)
    if (!directoryName) continue

    try {
      const bundle = await parseProjectFile(await file.text())
      bundle.project = { ...bundle.project, directoryName }
      bundles.push(bundle)
    } catch (error) {
      errors.push(`${path}：${error instanceof Error ? error.message : '读取失败'}`)
    }
  }

  return { bundles, errors }
}
