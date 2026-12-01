import type { ProjectBundle } from './backup'
import type { LedgerDb } from './db'
import type { LedgerRepository } from './repository'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/**
 * 数据仓储。
 *
 * 仓储负责持久化与级联删除，不含业务规则；
 * 业务规则由 src/domain 纯函数负责，两层互不依赖方向。
 */
export class LedgerRepo implements LedgerRepository {
  constructor(readonly db: LedgerDb) {}

  // ---------- 项目 ----------

  async putProject(project: Project): Promise<void> {
    await this.db.projects.put(project)
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.db.projects.get(id)
  }

  async listProjects(): Promise<Project[]> {
    const projects = await this.db.projects.toArray()
    return projects.sort((a, b) => a.order - b.order)
  }

  async deleteProject(id: string): Promise<void> {
    await this.db.projects.delete(id)
  }

  /** 删除项目并级联删除其路线、节点、代办与问题 */
  async deleteProjectCascade(id: string): Promise<void> {
    const tracks = await this.db.tracks.where('projectId').equals(id).toArray()
    const trackIds = tracks.map((t) => t.id)

    await this.db.transaction(
      'rw',
      [this.db.projects, this.db.tracks, this.db.nodes, this.db.todos, this.db.issues],
      async () => {
        for (const trackId of trackIds) {
          await this.deleteTrackContent(trackId)
        }
        await this.db.tracks.bulkDelete(trackIds)
        await this.db.projects.delete(id)
      },
    )
  }

  // ---------- 路线 ----------

  async putTrack(track: Track): Promise<void> {
    await this.db.tracks.put(track)
  }

  async getTrack(id: string): Promise<Track | undefined> {
    return this.db.tracks.get(id)
  }

  async listTracks(projectId: string): Promise<Track[]> {
    const tracks = await this.db.tracks.where('projectId').equals(projectId).toArray()
    return tracks.sort((a, b) => a.order - b.order)
  }

  async deleteTrack(id: string): Promise<void> {
    await this.db.tracks.delete(id)
  }

  /** 删除路线并级联删除其节点、代办与问题 */
  async deleteTrackCascade(id: string): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.tracks, this.db.nodes, this.db.todos, this.db.issues],
      async () => {
        await this.deleteTrackContent(id)
        await this.db.tracks.delete(id)
      },
    )
  }

  // ---------- 节点 ----------

  async putNode(node: Node): Promise<void> {
    await this.db.nodes.put(node)
  }

  async getNode(id: string): Promise<Node | undefined> {
    return this.db.nodes.get(id)
  }

  async listNodes(trackId: string): Promise<Node[]> {
    const nodes = await this.db.nodes.where('trackId').equals(trackId).toArray()
    return nodes.sort((a, b) => a.order - b.order)
  }

  async deleteNode(id: string): Promise<void> {
    await this.db.nodes.delete(id)
  }

  /** 删除节点并级联删除其代办与问题 */
  async deleteNodeCascade(id: string): Promise<void> {
    await this.db.transaction('rw', [this.db.nodes, this.db.todos, this.db.issues], async () => {
      await this.deleteNodeContent(id)
      await this.db.nodes.delete(id)
    })
  }

  // ---------- 代办 ----------

  async putTodo(todo: Todo): Promise<void> {
    await this.db.todos.put(todo)
  }

  async listTodos(nodeId: string): Promise<Todo[]> {
    return this.db.todos.where('nodeId').equals(nodeId).toArray()
  }

  async deleteTodo(id: string): Promise<void> {
    await this.db.todos.delete(id)
  }

  // ---------- 问题 ----------

  async putIssue(issue: Issue): Promise<void> {
    await this.db.issues.put(issue)
  }

  async listIssues(nodeId: string): Promise<Issue[]> {
    return this.db.issues.where('nodeId').equals(nodeId).toArray()
  }

  async deleteIssue(id: string): Promise<void> {
    await this.db.issues.delete(id)
  }

  // ---------- 组合操作 ----------

  /**
   * 保存节点及其代办与问题。
   *
   * 传入的代办与问题视为该节点的完整集合，
   * 不在集合内的既有条目会被移除。
   */
  async saveNodeWithContent(
    node: Node,
    todos: readonly Todo[],
    issues: readonly Issue[],
  ): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.nodes, this.db.todos, this.db.issues],
      async () => {
        const existingTodos = await this.db.todos.where('nodeId').equals(node.id).toArray()
        const existingIssues = await this.db.issues.where('nodeId').equals(node.id).toArray()

        const todoIds = new Set(todos.map((t) => t.id))
        const issueIds = new Set(issues.map((i) => i.id))

        const removedTodos = existingTodos.filter((t) => !todoIds.has(t.id)).map((t) => t.id)
        const removedIssues = existingIssues.filter((i) => !issueIds.has(i.id)).map((i) => i.id)

        await this.db.todos.bulkDelete(removedTodos)
        await this.db.issues.bulkDelete(removedIssues)
        await this.db.todos.bulkPut([...todos])
        await this.db.issues.bulkPut([...issues])
        await this.db.nodes.put(node)
      },
    )
  }

  // ---------- 组合操作 ----------

  /** 用备份中的工程整体替换现有全部数据 */
  async replaceAll(bundles: readonly ProjectBundle[]): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.projects, this.db.tracks, this.db.nodes, this.db.todos, this.db.issues],
      async () => {
        await this.db.projects.clear()
        await this.db.tracks.clear()
        await this.db.nodes.clear()
        await this.db.todos.clear()
        await this.db.issues.clear()

        for (const bundle of bundles) {
          await this.db.projects.put(bundle.project)
          await this.db.tracks.bulkPut([...bundle.tracks])
          await this.db.nodes.bulkPut([...bundle.nodes])
          await this.db.todos.bulkPut([...bundle.todos])
          await this.db.issues.bulkPut([...bundle.issues])
        }
      },
    )
  }

  // ---------- 内部级联 ----------

  /** 删除某路线下全部节点及其代办与问题 */
  private async deleteTrackContent(trackId: string): Promise<void> {
    const nodes = await this.db.nodes.where('trackId').equals(trackId).toArray()
    for (const node of nodes) {
      await this.deleteNodeContent(node.id)
    }
    await this.db.nodes.bulkDelete(nodes.map((n) => n.id))
  }

  /** 删除某节点下全部代办与问题 */
  private async deleteNodeContent(nodeId: string): Promise<void> {
    const todos = await this.db.todos.where('nodeId').equals(nodeId).toArray()
    const issues = await this.db.issues.where('nodeId').equals(nodeId).toArray()
    await this.db.todos.bulkDelete(todos.map((t) => t.id))
    await this.db.issues.bulkDelete(issues.map((i) => i.id))
  }
}
