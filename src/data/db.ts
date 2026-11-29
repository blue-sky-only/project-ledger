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
  }
}

/** 创建一个数据库实例。测试中传入独立名称以隔离数据。 */
export function createLedgerDb(name?: string): LedgerDb {
  return new LedgerDb(name)
}

/** 应用运行时使用的默认数据库实例 */
export const db = createLedgerDb()
