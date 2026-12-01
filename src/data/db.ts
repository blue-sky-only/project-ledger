import Dexie, { type Table } from 'dexie'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/** 应用设置项，目前用于保存项目根目录句柄 */
export interface LedgerSetting {
  key: string
  value: unknown
}

/**
 * 本地数据层。
 *
 * 数据仅保存在浏览器 IndexedDB 中，不发送任何网络请求。
 */
export class LedgerDb extends Dexie {
  projects!: Table<Project, string>
  tracks!: Table<Track, string>
  nodes!: Table<Node, string>
  todos!: Table<Todo, string>
  issues!: Table<Issue, string>
  settings!: Table<LedgerSetting, string>

  constructor(name = 'project-ledger') {
    super(name)
    this.version(1).stores({
      projects: 'id, name, updatedAt',
      tracks: 'id, projectId, order',
      nodes: 'id, trackId, order, status',
      todos: 'id, nodeId, done',
      issues: 'id, nodeId, status',
    })
    this.version(2).stores({
      settings: 'key',
    })
    this.version(3)
      .stores({
        projects: 'id, name, order, updatedAt',
      })
      .upgrade(async (tx) => {
        const table = tx.table('projects')
        const projects = (await table.toArray()) as Project[]
        // 按创建时间升序回填稠密顺序 0..n-1。
        // 升级前旧库的列表顺序实为 IndexedDB 主键 id 升序（id 是随机 UUID，与创建时间无关），
        // 因此升级后列表改为按创建时间展示，与升级前的主键顺序不同，属于用户可见的顺序变化。
        const sorted = [...projects].sort(compareByCreatedAt)
        await table.bulkPut(sorted.map((project, index) => ({ ...project, order: index })))
      })
  }
}

/**
 * 按创建时间升序比较两个工程。
 *
 * 用 Date.parse 解析出真实时间戳再比较，避免 localeCompare 依赖 locale 排序规则：
 * 带时区偏移的时间戳按字符串比较并不等于真实时间先后。
 * 创建时间无法解析时退回到按字符串码位比较，保证比较结果确定。
 */
function compareByCreatedAt(a: Project, b: Project): number {
  const timeA = Date.parse(a.createdAt)
  const timeB = Date.parse(b.createdAt)
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
    if (a.createdAt === b.createdAt) {
      return 0
    }
    return a.createdAt < b.createdAt ? -1 : 1
  }
  return timeA - timeB
}

/** 创建一个数据库实例。测试中传入独立名称以隔离数据。 */
export function createLedgerDb(name?: string): LedgerDb {
  return new LedgerDb(name)
}

/** 应用运行时使用的默认数据库实例 */
export const db = createLedgerDb()
