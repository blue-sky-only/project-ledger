import type { ProjectBundle } from './backup'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/**
 * 数据仓储接口。
 *
 * 界面层只依赖这个接口，不依赖具体实现：
 * 生产环境用 Dexie 版的 LedgerRepo，测试用内存版 InMemoryRepo。
 */
export interface LedgerRepository {
  putProject(project: Project): Promise<void>
  getProject(id: string): Promise<Project | undefined>
  listProjects(): Promise<Project[]>
  deleteProject(id: string): Promise<void>
  deleteProjectCascade(id: string): Promise<void>

  putTrack(track: Track): Promise<void>
  getTrack(id: string): Promise<Track | undefined>
  listTracks(projectId: string): Promise<Track[]>
  deleteTrack(id: string): Promise<void>
  deleteTrackCascade(id: string): Promise<void>

  putNode(node: Node): Promise<void>
  getNode(id: string): Promise<Node | undefined>
  listNodes(trackId: string): Promise<Node[]>
  deleteNode(id: string): Promise<void>
  deleteNodeCascade(id: string): Promise<void>

  putTodo(todo: Todo): Promise<void>
  listTodos(nodeId: string): Promise<Todo[]>
  deleteTodo(id: string): Promise<void>

  putIssue(issue: Issue): Promise<void>
  listIssues(nodeId: string): Promise<Issue[]>
  deleteIssue(id: string): Promise<void>

  saveNodeWithContent(
    node: Node,
    todos: readonly Todo[],
    issues: readonly Issue[],
  ): Promise<void>

  /** 用备份中的工程整体替换现有全部数据 */
  replaceAll(bundles: readonly ProjectBundle[]): Promise<void>
}
