import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/** 备份文件的格式标识 */
export const BACKUP_FORMAT = 'project-ledger/backup'
/** 备份文件的结构版本 */
export const BACKUP_VERSION = 1
/** 单个工程目录文件的格式标识 */
export const PROJECT_FILE_FORMAT = 'project-ledger/project'
/** 单个工程目录文件的结构版本 */
export const PROJECT_FILE_VERSION = 1

/** 一个工程及其全部明细数据 */
export interface ProjectBundle {
  project: Project
  tracks: Track[]
  nodes: Node[]
  todos: Todo[]
  issues: Issue[]
}

/** 全量备份文件的顶层结构 */
export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  exportedAt: string
  projects: ProjectBundle[]
}

/** 单个工程目录文件的结构 */
export interface ProjectFile {
  format: typeof PROJECT_FILE_FORMAT
  version: typeof PROJECT_FILE_VERSION
  exportedAt: string
  project: Project
  tracks: Track[]
  nodes: Node[]
  todos: Todo[]
  issues: Issue[]
}

/** 分组所需的扁平数据 */
export interface LedgerData {
  projects: readonly Project[]
  tracks: readonly Track[]
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  /** 归档工程；一并导出，归档不丢弃数据 */
  archivedProjects?: readonly Project[]
}

/**
 * 把扁平数据按工程分组。
 *
 * 归档工程与活动工程一并分组，两者都出现在备份与工程目录文件中。
 * 不属于任何工程的孤立记录会被忽略，避免导出脏数据。
 */
export function groupIntoBundles(data: LedgerData): ProjectBundle[] {
  const allProjects = [...data.projects, ...(data.archivedProjects ?? [])]

  return allProjects.map((project) => {
    const tracks = data.tracks.filter((track) => track.projectId === project.id)
    const trackIds = new Set(tracks.map((track) => track.id))
    const nodes = data.nodes.filter((node) => trackIds.has(node.trackId))
    const nodeIds = new Set(nodes.map((node) => node.id))

    return {
      project,
      tracks: [...tracks],
      nodes: [...nodes],
      todos: data.todos.filter((todo) => nodeIds.has(todo.nodeId)),
      issues: data.issues.filter((issue) => nodeIds.has(issue.nodeId)),
    }
  })
}

/** 构建备份对象 */
export function buildBackup(
  data: LedgerData,
  exportedAt: string = new Date().toISOString(),
): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    projects: groupIntoBundles(data),
  }
}

/** 序列化为可下载的 JSON 文本 */
export function serializeBackup(
  data: LedgerData,
  exportedAt: string = new Date().toISOString(),
): string {
  return JSON.stringify(buildBackup(data, exportedAt), null, 2)
}

/** 构建单个工程目录文件 */
export function buildProjectFile(
  bundle: ProjectBundle,
  exportedAt: string = new Date().toISOString(),
): ProjectFile {
  return {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    exportedAt,
    project: bundle.project,
    tracks: [...bundle.tracks],
    nodes: [...bundle.nodes],
    todos: [...bundle.todos],
    issues: [...bundle.issues],
  }
}

/** 序列化单个工程目录文件 */
export function serializeProjectFile(
  bundle: ProjectBundle,
  exportedAt: string = new Date().toISOString(),
): string {
  return JSON.stringify(buildProjectFile(bundle, exportedAt), null, 2)
}

/** 解析并校验单个工程目录文件 */
export function parseProjectFile(text: string): ProjectBundle {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的 JSON')
  }

  if (!isRecord(raw) || raw.format !== PROJECT_FILE_FORMAT) {
    throw new Error('不是本应用的工程目录文件')
  }
  if (raw.version !== PROJECT_FILE_VERSION) {
    throw new Error('工程目录文件版本不受支持')
  }

  try {
    return normalizeBundle(raw)
  } catch {
    throw new Error('工程目录文件中的工程数据不完整')
  }
}

/**
 * 解析导入文件，兼容全量备份与单个工程目录文件。
 *
 * 用户从项目目录中取得的 `project.json` 与手动导出的备份文件
 * 都可以通过同一个导入入口读取。
 */
export function parseImportText(text: string): ProjectBundle[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的 JSON')
  }

  if (isRecord(raw) && raw.format === PROJECT_FILE_FORMAT) {
    return [parseProjectFile(text)]
  }
  if (isRecord(raw) && raw.format === BACKUP_FORMAT) {
    return parseBackup(text)
  }
  throw new Error('不是本应用导出的备份或工程文件')
}

/**
 * 解析并校验备份文件。
 *
 * 任何结构性问题都抛出中文错误，调用方直接展示给用户。
 */
export function parseBackup(text: string): ProjectBundle[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的 JSON')
  }

  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) {
    throw new Error('不是本应用导出的备份文件')
  }
  if (raw.version !== BACKUP_VERSION) {
    throw new Error('备份文件版本不受支持')
  }
  if (!Array.isArray(raw.projects)) {
    throw new Error('备份文件缺少工程数据')
  }

  return raw.projects.map((entry) => normalizeBundle(entry))
}

function normalizeBundle(entry: unknown): ProjectBundle {
  if (!isRecord(entry) || !isRecord(entry.project)) {
    throw new Error('备份文件中的工程数据不完整')
  }

  const project = entry.project
  if (
    typeof project.id !== 'string' ||
    !project.id ||
    typeof project.name !== 'string' ||
    !project.name
  ) {
    throw new Error('备份文件中的工程数据不完整')
  }

  const normalizedProject = {
    ...(project as unknown as Project),
    // 旧版本备份没有 order 字段，这里先补 0 占位。
    // 按导入顺序重建稠密顺序属于后续任务的范围，当前解析阶段不做重建。
    order: typeof project.order === 'number' ? project.order : 0,
  }

  const tracks = records(entry.tracks).filter(
    (track) => typeof track.id === 'string' && track.projectId === project.id,
  ) as unknown as Track[]
  const trackIds = new Set(tracks.map((track) => track.id))

  const nodes = records(entry.nodes).filter(
    (node) =>
      typeof node.id === 'string' &&
      typeof node.trackId === 'string' &&
      trackIds.has(node.trackId),
  ) as unknown as Node[]
  const nodeIds = new Set(nodes.map((node) => node.id))

  const todos = records(entry.todos).filter(
    (todo) =>
      typeof todo.id === 'string' && typeof todo.nodeId === 'string' && nodeIds.has(todo.nodeId),
  ) as unknown as Todo[]
  const issues = records(entry.issues).filter(
    (issue) =>
      typeof issue.id === 'string' &&
      typeof issue.nodeId === 'string' &&
      nodeIds.has(issue.nodeId),
  ) as unknown as Issue[]

  return {
    project: normalizedProject,
    tracks,
    nodes,
    todos,
    issues,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}
