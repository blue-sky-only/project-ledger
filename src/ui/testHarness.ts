import type { ProjectBundle } from '@/data/backup'
import type { LedgerRepository } from '@/data/repository'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'
import { LedgerStore } from './store'

/**
 * 内存仓储，用于界面测试。
 *
 * 与 LedgerRepo 暴露同一组方法，界面层因此可以在测试中
 * 不触碰真实 IndexedDB。
 */
export class InMemoryRepo implements LedgerRepository {
  private projects = new Map<string, Project>()
  private tracks = new Map<string, Track>()
  private nodes = new Map<string, Node>()
  private todos = new Map<string, Todo>()
  private issues = new Map<string, Issue>()

  async putProject(project: Project): Promise<void> {
    this.projects.set(project.id, project)
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.projects.get(id)
  }

  async listProjects(): Promise<Project[]> {
    return [...this.projects.values()].sort((a, b) => a.order - b.order)
  }

  async deleteProject(id: string): Promise<void> {
    this.projects.delete(id)
  }

  async deleteProjectCascade(id: string): Promise<void> {
    const tracks = await this.listTracks(id)
    for (const track of tracks) {
      await this.deleteTrackCascade(track.id)
    }
    this.projects.delete(id)
  }

  async putTrack(track: Track): Promise<void> {
    this.tracks.set(track.id, track)
  }

  async getTrack(id: string): Promise<Track | undefined> {
    return this.tracks.get(id)
  }

  async listTracks(projectId: string): Promise<Track[]> {
    return [...this.tracks.values()]
      .filter((t) => t.projectId === projectId)
      .sort((a, b) => a.order - b.order)
  }

  async deleteTrack(id: string): Promise<void> {
    this.tracks.delete(id)
  }

  async deleteTrackCascade(id: string): Promise<void> {
    const nodes = await this.listNodes(id)
    for (const node of nodes) {
      await this.deleteNodeCascade(node.id)
    }
    this.tracks.delete(id)
  }

  async putNode(node: Node): Promise<void> {
    this.nodes.set(node.id, node)
  }

  async getNode(id: string): Promise<Node | undefined> {
    return this.nodes.get(id)
  }

  async listNodes(trackId: string): Promise<Node[]> {
    return [...this.nodes.values()]
      .filter((n) => n.trackId === trackId)
      .sort((a, b) => a.order - b.order)
  }

  async deleteNode(id: string): Promise<void> {
    this.nodes.delete(id)
  }

  async deleteNodeCascade(id: string): Promise<void> {
    for (const todo of await this.listTodos(id)) {
      this.todos.delete(todo.id)
    }
    for (const issue of await this.listIssues(id)) {
      this.issues.delete(issue.id)
    }
    this.nodes.delete(id)
  }

  async putTodo(todo: Todo): Promise<void> {
    this.todos.set(todo.id, todo)
  }

  async listTodos(nodeId: string): Promise<Todo[]> {
    return [...this.todos.values()].filter((t) => t.nodeId === nodeId)
  }

  async deleteTodo(id: string): Promise<void> {
    this.todos.delete(id)
  }

  async putIssue(issue: Issue): Promise<void> {
    this.issues.set(issue.id, issue)
  }

  async listIssues(nodeId: string): Promise<Issue[]> {
    return [...this.issues.values()].filter((i) => i.nodeId === nodeId)
  }

  async deleteIssue(id: string): Promise<void> {
    this.issues.delete(id)
  }

  async saveNodeWithContent(
    node: Node,
    todos: readonly Todo[],
    issues: readonly Issue[],
  ): Promise<void> {
    const existingTodos = await this.listTodos(node.id)
    const existingIssues = await this.listIssues(node.id)

    const todoIds = new Set(todos.map((t) => t.id))
    const issueIds = new Set(issues.map((i) => i.id))

    for (const todo of existingTodos) {
      if (!todoIds.has(todo.id)) this.todos.delete(todo.id)
    }
    for (const issue of existingIssues) {
      if (!issueIds.has(issue.id)) this.issues.delete(issue.id)
    }

    for (const todo of todos) this.todos.set(todo.id, todo)
    for (const issue of issues) this.issues.set(issue.id, issue)
    this.nodes.set(node.id, node)
  }

  async replaceAll(bundles: readonly ProjectBundle[]): Promise<void> {
    this.projects.clear()
    this.tracks.clear()
    this.nodes.clear()
    this.todos.clear()
    this.issues.clear()

    for (const bundle of bundles) {
      this.projects.set(bundle.project.id, bundle.project)
      for (const track of bundle.tracks) this.tracks.set(track.id, track)
      for (const node of bundle.nodes) this.nodes.set(node.id, node)
      for (const todo of bundle.todos) this.todos.set(todo.id, todo)
      for (const issue of bundle.issues) this.issues.set(issue.id, issue)
    }
  }
}

/**
 * 界面测试的统一入口：内存仓储 + 空白 store。
 */
export function createTestHarness(): LedgerStore {
  return new LedgerStore(new InMemoryRepo())
}
