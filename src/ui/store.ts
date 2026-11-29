import type { LedgerRepository } from '@/data/repository'
import { canDeleteNode, insertNode, moveNode } from '@/domain/structure'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/** 应用状态 */
export interface LedgerState {
  projects: Project[]
  tracks: Track[]
  nodes: Node[]
  todos: Todo[]
  issues: Issue[]
  selectedProjectId: string | null
  selectedNodeId: string | null
  /** 是否已完成首次加载 */
  loaded: boolean
}

/** 操作结果 */
export interface ActionResult {
  ok: boolean
  /** 失败原因，可直接展示给用户 */
  error?: string
}

type Listener = () => void

/**
 * 应用状态仓库。
 *
 * 状态本身是内存中的快照，写入持久层由 flush 负责；
 * 业务规则一律委托给 src/domain 的纯函数，本类不重复实现规则。
 */
export class LedgerStore {
  private state: LedgerState = {
    projects: [],
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
    selectedProjectId: null,
    selectedNodeId: null,
    loaded: false,
  }

  private listeners = new Set<Listener>()

  /** 待写入持久层的操作队列 */
  private pending: Array<() => Promise<void>> = []

  constructor(private readonly repo: LedgerRepository) {}

  // ---------- 订阅 ----------

  getState(): LedgerState {
    return this.state
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private setState(patch: Partial<LedgerState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** 排队一个持久化操作 */
  private enqueue(operation: () => Promise<void>): void {
    this.pending.push(operation)
  }

  /** 执行所有待写入的操作 */
  async flush(): Promise<void> {
    const operations = this.pending
    this.pending = []
    for (const operation of operations) {
      await operation()
    }
  }

  // ---------- 加载 ----------

  /** 从持久层载入全部数据 */
  async load(): Promise<void> {
    const projects = await this.repo.listProjects()
    const tracks: Track[] = []
    const nodes: Node[] = []
    const todos: Todo[] = []
    const issues: Issue[] = []

    for (const project of projects) {
      const projectTracks = await this.repo.listTracks(project.id)
      tracks.push(...projectTracks)
      for (const track of projectTracks) {
        const trackNodes = await this.repo.listNodes(track.id)
        nodes.push(...trackNodes)
        for (const node of trackNodes) {
          todos.push(...(await this.repo.listTodos(node.id)))
          issues.push(...(await this.repo.listIssues(node.id)))
        }
      }
    }

    this.setState({
      projects,
      tracks,
      nodes,
      todos,
      issues,
      selectedProjectId: projects[0]?.id ?? null,
      loaded: true,
    })
  }

  // ---------- 选择 ----------

  selectProject(projectId: string | null): void {
    this.setState({ selectedProjectId: projectId, selectedNodeId: null })
  }

  selectNode(nodeId: string | null): void {
    this.setState({ selectedNodeId: nodeId })
  }

  // ---------- 工程 ----------

  /** 新建工程 */
  createProject(name: string): ActionResult {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const project: Project = {
      id: generateId(),
      name: trimmed,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }

    this.setState({
      projects: [...this.state.projects, project],
      // 新建工程后进入该工程，便于立即开始记录。
      selectedProjectId: project.id,
      selectedNodeId: null,
    })

    this.enqueue(() => this.repo.putProject(project))
    return { ok: true }
  }

  /** 重命名工程 */
  renameProject(projectId: string, name: string): ActionResult {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    const updated: Project = { ...project, name: trimmed, updatedAt: nowIso() }
    this.setState({
      projects: this.state.projects.map((p) => (p.id === projectId ? updated : p)),
    })

    this.enqueue(() => this.repo.putProject(updated))
    return { ok: true }
  }

  /** 删除工程并级联删除其下全部内容 */
  deleteProject(projectId: string): ActionResult {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    const trackIds = this.state.tracks.filter((t) => t.projectId === projectId).map((t) => t.id)
    const nodeIds = this.state.nodes.filter((n) => trackIds.includes(n.trackId)).map((n) => n.id)

    this.setState({
      projects: this.state.projects.filter((p) => p.id !== projectId),
      tracks: this.state.tracks.filter((t) => t.projectId !== projectId),
      nodes: this.state.nodes.filter((n) => !nodeIds.includes(n.id)),
      todos: this.state.todos.filter((t) => !nodeIds.includes(t.nodeId)),
      issues: this.state.issues.filter((i) => !nodeIds.includes(i.nodeId)),
      selectedProjectId:
        this.state.selectedProjectId === projectId ? null : this.state.selectedProjectId,
      selectedNodeId: null,
    })

    this.enqueue(() => this.repo.deleteProjectCascade(projectId))
    return { ok: true }
  }

  // ---------- 路线 ----------

  /** 新建路线 */
  createTrack(projectId: string, name: string): ActionResult {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const existing = this.state.tracks.filter((t) => t.projectId === projectId)
    const track: Track = {
      id: generateId(),
      projectId,
      name: trimmed,
      order: existing.length,
      createdAt: nowIso(),
    }

    this.setState({ tracks: [...this.state.tracks, track] })
    this.enqueue(() => this.repo.putTrack(track))
    return { ok: true }
  }

  /** 重命名路线 */
  renameTrack(trackId: string, name: string): ActionResult {
    const trimmed = name.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const track = this.state.tracks.find((t) => t.id === trackId)
    if (!track) return { ok: false, error: '路线不存在' }

    const updated: Track = { ...track, name: trimmed }
    this.setState({ tracks: this.state.tracks.map((t) => (t.id === trackId ? updated : t)) })

    this.enqueue(() => this.repo.putTrack(updated))
    return { ok: true }
  }

  /** 删除路线并级联删除其节点 */
  deleteTrack(trackId: string): ActionResult {
    const track = this.state.tracks.find((t) => t.id === trackId)
    if (!track) return { ok: false, error: '路线不存在' }

    const nodeIds = this.state.nodes.filter((n) => n.trackId === trackId).map((n) => n.id)

    this.setState({
      tracks: this.state.tracks.filter((t) => t.id !== trackId),
      nodes: this.state.nodes.filter((n) => n.trackId !== trackId),
      todos: this.state.todos.filter((t) => !nodeIds.includes(t.nodeId)),
      issues: this.state.issues.filter((i) => !nodeIds.includes(i.nodeId)),
    })

    this.enqueue(() => this.repo.deleteTrackCascade(trackId))
    return { ok: true }
  }

  // ---------- 节点 ----------

  /** 新建节点，插入到该路线当前推进点之后 */
  createNode(trackId: string, title: string): ActionResult {
    const trimmed = title.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const trackNodes = this.state.nodes.filter((n) => n.trackId === trackId)
    const node: Node = {
      id: generateId(),
      trackId,
      title: trimmed,
      status: 'pending',
      awaitingConfirm: false,
      order: trackNodes.length,
      createdAt: nowIso(),
    }

    const inserted = insertNode(this.state.nodes, trackId, node)
    this.setState({ nodes: inserted })

    this.enqueue(() => this.repo.putNode(node))
    return { ok: true }
  }

  /** 编辑节点字段。标题为空时拒绝。 */
  updateNode(nodeId: string, patch: Partial<Pick<Node, 'title' | 'description' | 'owner' | 'dueDate'>>): ActionResult {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }

    if (patch.title !== undefined && !patch.title.trim()) {
      return { ok: false, error: '标题不能为空' }
    }

    const updated: Node = {
      ...node,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() : node.title,
    }

    this.setState({
      nodes: this.state.nodes.map((n) => (n.id === nodeId ? updated : n)),
    })

    this.enqueue(() => this.repo.putNode(updated))
    return { ok: true }
  }

  /** 删除节点并级联删除其代办与问题 */
  deleteNode(nodeId: string): ActionResult {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }
    if (!canDeleteNode(node)) return { ok: false, error: '已完成节点需先回退才能删除' }

    this.setState({
      nodes: this.state.nodes.filter((n) => n.id !== nodeId),
      todos: this.state.todos.filter((t) => t.nodeId !== nodeId),
      issues: this.state.issues.filter((i) => i.nodeId !== nodeId),
      selectedNodeId: this.state.selectedNodeId === nodeId ? null : this.state.selectedNodeId,
    })

    this.enqueue(() => this.repo.deleteNodeCascade(nodeId))
    return { ok: true }
  }

  /** 拖拽调整节点顺序 */
  moveNode(nodeId: string, position: 'before' | 'after', targetId: string): ActionResult {
    const source = this.state.nodes.find((n) => n.id === nodeId)
    if (!source) return { ok: false, error: '节点不存在' }
    if (source.status !== 'pending') {
      return { ok: false, error: '已推进过的节点位置锁定' }
    }

    const moved = moveNode(this.state.nodes, nodeId, position, targetId)

    // 与移动前比较同路线的节点顺序，判断是否真的发生了移动。
    const before = this.state.nodes
      .filter((n) => n.trackId === source.trackId)
      .map((n) => n.id)
    const after = moved
      .filter((n) => n.trackId === source.trackId)
      .map((n) => n.id)

    if (before.join(',') === after.join(',')) {
      return { ok: false, error: '该位置不可移动' }
    }

    this.setState({ nodes: moved })

    const updated = moved.filter((n) => n.trackId === source.trackId)
    for (const node of updated) {
      this.enqueue(() => this.repo.putNode(node))
    }
    return { ok: true }
  }
}

/** 生成唯一 id */
function generateId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/** 当前时间的 ISO 字符串 */
function nowIso(): string {
  return new Date().toISOString()
}
