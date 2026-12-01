import type { ProjectBundle } from '@/data/backup'
import type { LedgerRepository } from '@/data/repository'
import { partitionProjects, sortArchivedProjects } from '@/domain/archive'
import { completeNode, confirmNode } from '@/domain/completion'
import { detectImplicitRollback, type EditOperation } from '@/domain/implicitRollback'
import { moveProjectOrder, reindexProjects, sortProjects } from '@/domain/projectOrder'
import { rollbackTo } from '@/domain/rollback'
import { canDeleteNode, insertNode, moveNode, removeNode } from '@/domain/structure'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

/** 应用状态 */
export interface LedgerState {
  /** 活动工程，项目栏展示的就是它；order 为稠密整数 0..n-1 */
  projects: Project[]
  /** 归档工程，只在归档页出现；order 表示归档先后，稠密整数 0..n-1 */
  archivedProjects: Project[]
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
    archivedProjects: [],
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

  /** 正在执行的持久化链，用于串行化多次 flush 调用 */
  private flushing: Promise<void> | null = null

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

  /**
   * 执行所有待写入的操作。
   *
   * 多次并发调用会依次排队执行，保证持久层中的写入顺序与操作顺序一致，
   * 避免较慢的旧写入晚于新写入完成、反而覆盖较新的修改。
   */
  async flush(): Promise<void> {
    const previous = this.flushing ?? Promise.resolve()

    // 前一次写入失败时仍继续执行后续写入，由各自的调用方处理错误。
    const current = previous.catch(() => undefined).then(async () => {
      while (this.pending.length > 0) {
        const operations = this.pending
        this.pending = []
        for (const operation of operations) {
          await operation()
        }
      }
    })

    this.flushing = current
    try {
      await current
    } finally {
      if (this.flushing === current) {
        this.flushing = null
      }
    }
  }

  // ---------- 加载 ----------

  /** 从持久层载入全部数据 */
  async load(): Promise<void> {
    // 活动工程与归档工程的 order 含义不同，需先拆分再各自排序。
    const { active, archived } = partitionProjects(await this.repo.listProjects())
    const projects = sortProjects(active)
    const archivedProjects = sortArchivedProjects(archived)
    const tracks: Track[] = []
    const nodes: Node[] = []
    const todos: Todo[] = []
    const issues: Issue[] = []

    // 归档工程的明细数据一并载入，归档页要显示路线与节点数量。
    for (const project of [...projects, ...archivedProjects]) {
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
      archivedProjects,
      tracks,
      nodes,
      todos,
      issues,
      // 只能选中活动工程，归档工程在恢复前不可进入。
      selectedProjectId: projects[0]?.id ?? null,
      loaded: true,
    })
  }

  /** 用备份数据整体替换本机数据 */
  async importBundles(bundles: readonly ProjectBundle[]): Promise<void> {
    await this.flush()
    // 导入顺序即展示顺序，重建 order 避免与既有数据撞号。
    // 活动工程与归档工程的 order 含义不同，各自重建。
    const active = bundles.filter((bundle) => !bundle.project.archivedAt)
    const archived = bundles.filter((bundle) => bundle.project.archivedAt)
    const ordered = [
      ...active.map((bundle, index) => ({
        ...bundle,
        project: { ...bundle.project, order: index },
      })),
      ...archived.map((bundle, index) => ({
        ...bundle,
        project: { ...bundle.project, order: index },
      })),
    ]
    await this.repo.replaceAll(ordered)
    await this.load()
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
      // 新建工程追加到末尾。
      order: this.state.projects.length,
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

  /**
   * 记录工程绑定的目录名。
   *
   * 目录名由项目根目录同步逻辑生成，工程改名时也会更新。
   */
  setProjectDirectoryName(projectId: string, directoryName: string): ActionResult {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    const trimmed = directoryName.trim()
    if (!trimmed) return { ok: false, error: '目录名不能为空' }
    if (project.directoryName === trimmed) return { ok: true }

    const updated: Project = { ...project, directoryName: trimmed, updatedAt: nowIso() }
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
    // 删除后把剩余工程的 order 重排为稠密整数，避免后续新建时出现重复。
    const previousOrders = new Map(this.state.projects.map((p) => [p.id, p.order]))
    const remainingProjects = reindexProjects(
      this.state.projects.filter((p) => p.id !== projectId),
    )

    this.setState({
      projects: remainingProjects,
      tracks: this.state.tracks.filter((t) => t.projectId !== projectId),
      nodes: this.state.nodes.filter((n) => !nodeIds.includes(n.id)),
      todos: this.state.todos.filter((t) => !nodeIds.includes(t.nodeId)),
      issues: this.state.issues.filter((i) => !nodeIds.includes(i.nodeId)),
      // 删除当前工程后自动选中剩余的第一个，避免主区误显示为「没有路线」。
      selectedProjectId:
        this.state.selectedProjectId === projectId
          ? (remainingProjects[0]?.id ?? null)
          : this.state.selectedProjectId,
      selectedNodeId: null,
    })

    // 顺序发生变化的工程需要落盘，否则删除后再新建会出现重复 order。
    for (const remaining of remainingProjects) {
      if (previousOrders.get(remaining.id) !== remaining.order) {
        this.enqueue(() => this.repo.putProject(remaining))
      }
    }

    this.enqueue(() => this.repo.deleteProjectCascade(projectId))
    return { ok: true }
  }

  // ---------- 归档 ----------

  /**
   * 归档工程。
   *
   * 工程离开项目栏并进入归档列表，明细数据完整保留。
   * 归档可撤销，与不可撤销的删除是两回事。
   */
  archiveProject(projectId: string): ActionResult {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    // 活动工程移除后要重排 order，否则后续新建会出现重复。
    const previousOrders = new Map(this.state.projects.map((p) => [p.id, p.order]))
    const remainingProjects = reindexProjects(
      this.state.projects.filter((p) => p.id !== projectId),
    )
    // 归档工程的 order 表示归档先后，与活动工程的展示顺序含义不同。
    const archived: Project = {
      ...project,
      order: this.state.archivedProjects.length,
      archivedAt: nowIso(),
      updatedAt: nowIso(),
    }

    this.setState({
      projects: remainingProjects,
      archivedProjects: [...this.state.archivedProjects, archived],
      // 归档当前工程后自动选中剩余的第一个，避免主区误显示为「没有路线」。
      selectedProjectId:
        this.state.selectedProjectId === projectId
          ? (remainingProjects[0]?.id ?? null)
          : this.state.selectedProjectId,
      selectedNodeId: null,
    })

    // 顺序发生变化的工程需要落盘。
    for (const remaining of remainingProjects) {
      if (previousOrders.get(remaining.id) !== remaining.order) {
        this.enqueue(() => this.repo.putProject(remaining))
      }
    }
    this.enqueue(() => this.repo.putProject(archived))
    return { ok: true }
  }

  /**
   * 恢复归档工程。
   *
   * 工程回到项目栏末尾，归档时间被清除。
   */
  restoreProject(projectId: string): ActionResult {
    const project = this.state.archivedProjects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '归档工程不存在' }

    const previousOrders = new Map(this.state.archivedProjects.map((p) => [p.id, p.order]))
    const remainingArchived = reindexProjects(
      this.state.archivedProjects.filter((p) => p.id !== projectId),
    )
    // 恢复后回到活动列表末尾，清除归档时间。
    const { archivedAt: _archivedAt, ...rest } = project
    const restored: Project = {
      ...rest,
      order: this.state.projects.length,
      updatedAt: nowIso(),
    }

    this.setState({
      projects: [...this.state.projects, restored],
      archivedProjects: remainingArchived,
    })

    for (const remaining of remainingArchived) {
      if (previousOrders.get(remaining.id) !== remaining.order) {
        this.enqueue(() => this.repo.putProject(remaining))
      }
    }
    this.enqueue(() => this.repo.putProject(restored))
    return { ok: true }
  }

  /**
   * 彻底删除归档工程。
   *
   * 与归档不同，此操作不可撤销，连同路线、节点、代办与问题一并清除。
   */
  purgeProject(projectId: string): ActionResult {
    const project = this.state.archivedProjects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '归档工程不存在' }

    const trackIds = this.state.tracks.filter((t) => t.projectId === projectId).map((t) => t.id)
    const nodeIds = this.state.nodes.filter((n) => trackIds.includes(n.trackId)).map((n) => n.id)
    const previousOrders = new Map(this.state.archivedProjects.map((p) => [p.id, p.order]))
    const remainingArchived = reindexProjects(
      this.state.archivedProjects.filter((p) => p.id !== projectId),
    )

    this.setState({
      archivedProjects: remainingArchived,
      tracks: this.state.tracks.filter((t) => t.projectId !== projectId),
      nodes: this.state.nodes.filter((n) => !nodeIds.includes(n.id)),
      todos: this.state.todos.filter((t) => !nodeIds.includes(t.nodeId)),
      issues: this.state.issues.filter((i) => !nodeIds.includes(i.nodeId)),
    })

    for (const remaining of remainingArchived) {
      if (previousOrders.get(remaining.id) !== remaining.order) {
        this.enqueue(() => this.repo.putProject(remaining))
      }
    }

    this.enqueue(() => this.repo.deleteProjectCascade(projectId))
    return { ok: true }
  }

  /** 拖拽落点提交：把工程移到目标下标 */
  moveProject(projectId: string, targetIndex: number): ActionResult {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    const moved = moveProjectOrder(this.state.projects, projectId, targetIndex)

    // 顺序没有变化时不写盘，避免无意义的写入。
    const before = this.state.projects.map((p) => p.id).join(',')
    const after = moved.map((p) => p.id).join(',')
    if (before === after) return { ok: true }

    // 记录移动前的顺序，用于判断哪些工程需要落盘。
    const previousOrders = new Map(this.state.projects.map((p) => [p.id, p.order]))

    this.setState({ projects: moved })

    // 只落盘顺序真正变化的工程。
    for (const updated of moved) {
      if (previousOrders.get(updated.id) !== updated.order) {
        this.enqueue(() => this.repo.putProject(updated))
      }
    }
    return { ok: true }
  }

  /** 键盘上下移动工程：offset 为 -1 或 1 */
  shiftProject(projectId: string, offset: number): ActionResult {
    const index = this.state.projects.findIndex((p) => p.id === projectId)
    if (index < 0) return { ok: false, error: '工程不存在' }

    const target = index + offset
    if (target < 0 || target > this.state.projects.length - 1) {
      return { ok: false, error: '已经在边界位置' }
    }

    return this.moveProject(projectId, target)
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
    const previousOrders = new Map(this.state.tracks.map((t) => [t.id, t.order]))

    // 删除后把同工程剩余路线的 order 重排为稠密整数，避免后续新建时出现重复。
    const remainingTracks = this.state.tracks.filter((t) => t.id !== trackId)
    const reindexed = remainingTracks
      .filter((t) => t.projectId === track.projectId)
      .sort((a, b) => a.order - b.order)
      .map((t, index) => (t.order === index ? t : { ...t, order: index }))
    const reindexedById = new Map(reindexed.map((t) => [t.id, t]))

    this.setState({
      tracks: remainingTracks.map((t) => reindexedById.get(t.id) ?? t),
      nodes: this.state.nodes.filter((n) => n.trackId !== trackId),
      todos: this.state.todos.filter((t) => !nodeIds.includes(t.nodeId)),
      issues: this.state.issues.filter((i) => !nodeIds.includes(i.nodeId)),
      selectedNodeId:
        this.state.selectedNodeId && nodeIds.includes(this.state.selectedNodeId)
          ? null
          : this.state.selectedNodeId,
    })

    for (const t of reindexed) {
      if (previousOrders.get(t.id) !== t.order) {
        this.enqueue(() => this.repo.putTrack(t))
      }
    }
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

    // 删除后重排 order 并重算状态：其后第一个非完成节点接管推进点。
    const next = removeNode(this.state.nodes, nodeId)
    const trackNodes = next.filter((n) => n.trackId === node.trackId)

    this.setState({
      nodes: next,
      todos: this.state.todos.filter((t) => t.nodeId !== nodeId),
      issues: this.state.issues.filter((i) => i.nodeId !== nodeId),
      selectedNodeId: this.state.selectedNodeId === nodeId ? null : this.state.selectedNodeId,
    })

    // 先保存重排后的节点，再级联删除被删节点及其代办与问题。
    for (const n of trackNodes) {
      this.enqueue(() => this.repo.putNode(n))
    }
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

  // ---------- 代办与问题 ----------

  /**
   * 新增代办。
   *
   * 若该操作让节点的完成条件由真变假，自动触发回退。
   */
  addTodo(nodeId: string, title: string): ActionResult {
    const trimmed = title.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }

    const todo: Todo = {
      id: generateId(),
      nodeId,
      title: trimmed,
      done: false,
      createdAt: nowIso(),
    }

    this.setState({ todos: [...this.state.todos, todo] })
    this.enqueue(() => this.repo.putTodo(todo))

    this.applyImplicitRollback(nodeId, {
      kind: 'todoAdded',
      nodeId,
      title: trimmed,
      done: false,
    })

    return { ok: true }
  }

  /**
   * 修改代办标题。
   *
   * 编辑标题不改变完成条件，因此不触发隐式回退。
   */
  updateTodo(todoId: string, title: string): ActionResult {
    const todo = this.state.todos.find((t) => t.id === todoId)
    if (!todo) return { ok: false, error: '代办不存在' }

    const trimmed = title.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const updated: Todo = { ...todo, title: trimmed }
    this.setState({
      todos: this.state.todos.map((t) => (t.id === todoId ? updated : t)),
    })
    this.enqueue(() => this.repo.putTodo(updated))
    return { ok: true }
  }

  /** 勾选或取消勾选代办 */
  toggleTodo(todoId: string, done: boolean): ActionResult {
    const todo = this.state.todos.find((t) => t.id === todoId)
    if (!todo) return { ok: false, error: '代办不存在' }

    const updated: Todo = { ...todo, done }
    this.setState({
      todos: this.state.todos.map((t) => (t.id === todoId ? updated : t)),
    })
    this.enqueue(() => this.repo.putTodo(updated))

    this.applyImplicitRollback(todo.nodeId, {
      kind: 'todoToggled',
      nodeId: todo.nodeId,
      title: todo.title,
      done,
    })

    return { ok: true }
  }

  /** 删除代办 */
  removeTodo(todoId: string): ActionResult {
    const todo = this.state.todos.find((t) => t.id === todoId)
    if (!todo) return { ok: false, error: '代办不存在' }

    this.setState({ todos: this.state.todos.filter((t) => t.id !== todoId) })
    this.enqueue(() => this.repo.deleteTodo(todoId))

    return { ok: true }
  }

  /** 新增问题 */
  addIssue(nodeId: string, title: string, description?: string): ActionResult {
    const trimmed = title.trim()
    if (!trimmed) return { ok: false, error: '标题不能为空' }

    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }

    const issue: Issue = {
      id: generateId(),
      nodeId,
      title: trimmed,
      description,
      status: 'open',
      createdAt: nowIso(),
    }

    this.setState({ issues: [...this.state.issues, issue] })
    this.enqueue(() => this.repo.putIssue(issue))

    this.applyImplicitRollback(nodeId, {
      kind: 'issueAdded',
      nodeId,
      title: trimmed,
      status: 'open',
    })

    return { ok: true }
  }

  /**
   * 修改问题标题，以及已解决问题可选的解决说明。
   *
   * 编辑标题或说明不改变完成条件，因此不触发隐式回退，也不更新 resolvedAt。
   */
  updateIssue(issueId: string, title: string, resolution?: string): ActionResult {
    const issue = this.state.issues.find((i) => i.id === issueId)
    if (!issue) return { ok: false, error: '问题不存在' }

    const trimmedTitle = title.trim()
    if (!trimmedTitle) return { ok: false, error: '标题不能为空' }

    const trimmedResolution = resolution?.trim()
    if (resolution !== undefined && !trimmedResolution) {
      return { ok: false, error: '解决说明不能为空' }
    }

    const updated: Issue = { ...issue, title: trimmedTitle }
    if (trimmedResolution) {
      updated.resolution = trimmedResolution
    }

    this.setState({
      issues: this.state.issues.map((i) => (i.id === issueId ? updated : i)),
    })
    this.enqueue(() => this.repo.putIssue(updated))
    return { ok: true }
  }

  /** 标记问题已解决。解决说明必填，空说明不会覆盖已有说明。 */
  resolveIssue(issueId: string, resolution: string): ActionResult {
    const issue = this.state.issues.find((i) => i.id === issueId)
    if (!issue) return { ok: false, error: '问题不存在' }

    const trimmed = (resolution ?? '').trim()
    if (!trimmed) return { ok: false, error: '解决说明不能为空' }

    const updated: Issue = {
      ...issue,
      status: 'resolved',
      resolution: trimmed,
      resolvedAt: nowIso(),
    }

    this.setState({
      issues: this.state.issues.map((i) => (i.id === issueId ? updated : i)),
    })
    this.enqueue(() => this.repo.putIssue(updated))

    return { ok: true }
  }

  /** 撤销问题解决 */
  reopenIssue(issueId: string): ActionResult {
    const issue = this.state.issues.find((i) => i.id === issueId)
    if (!issue) return { ok: false, error: '问题不存在' }

    const updated: Issue = { ...issue, status: 'open' }

    this.setState({
      issues: this.state.issues.map((i) => (i.id === issueId ? updated : i)),
    })
    this.enqueue(() => this.repo.putIssue(updated))

    this.applyImplicitRollback(issue.nodeId, {
      kind: 'issueReopened',
      nodeId: issue.nodeId,
      title: issue.title,
    })

    return { ok: true }
  }

  /** 删除问题 */
  removeIssue(issueId: string): ActionResult {
    const issue = this.state.issues.find((i) => i.id === issueId)
    if (!issue) return { ok: false, error: '问题不存在' }

    this.setState({ issues: this.state.issues.filter((i) => i.id !== issueId) })
    this.enqueue(() => this.repo.deleteIssue(issueId))

    return { ok: true }
  }

  /**
   * 根据一次内容编辑判断是否隐式触发回退。
   *
   * 触发时把节点退回进行中，并把自动生成的原因写入节点与受影响的下游节点。
   */
  private applyImplicitRollback(nodeId: string, operation: EditOperation): void {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return

    const reason = detectImplicitRollback(operation, node)
    if (!reason) return

    const rolled = rollbackTo(this.state.nodes, nodeId, reason)
    this.setState({ nodes: rolled })

    for (const updated of rolled.filter((n) => n.trackId === node.trackId)) {
      this.enqueue(() => this.repo.putNode(updated))
    }
  }

  /** 将节点标记为已完成（供推进流程使用） */
  markNodeCompleted(nodeId: string): ActionResult {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }

    const todos = this.state.todos.filter((t) => t.nodeId === nodeId)
    const issues = this.state.issues.filter((i) => i.nodeId === nodeId)

    const next = completeNode(this.state.nodes, nodeId, todos, issues)
    const updated = next.find((n) => n.id === nodeId)
    if (!updated || updated.status !== 'completed') {
      return { ok: false, error: '还有代办未完成或问题未解决' }
    }

    this.setState({ nodes: next })

    for (const n of next.filter((n) => n.trackId === node.trackId)) {
      this.enqueue(() => this.repo.putNode(n))
    }
    return { ok: true }
  }

  /**
   * 确认完成。
   *
   * 用于「需重新确认」恢复链：跳过完成条件校验直接完成。
   */
  confirmNodeCompleted(nodeId: string): ActionResult {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }
    if (!node.awaitingConfirm) return { ok: false, error: '该节点不处于待确认状态' }

    const next = confirmNode(this.state.nodes, nodeId)
    this.setState({ nodes: next })

    for (const n of next.filter((n) => n.trackId === node.trackId)) {
      this.enqueue(() => this.repo.putNode(n))
    }
    return { ok: true }
  }

  /** 回退节点到上一步 */
  rollbackNode(nodeId: string, reason: string): ActionResult {
    const node = this.state.nodes.find((n) => n.id === nodeId)
    if (!node) return { ok: false, error: '节点不存在' }

    const trimmed = reason.trim()
    if (!trimmed) return { ok: false, error: '回退原因不能为空' }

    const next = rollbackTo(this.state.nodes, nodeId, trimmed)
    const updated = next.find((n) => n.id === nodeId)
    if (!updated || updated.status !== 'active') {
      return { ok: false, error: '该节点不可回退' }
    }

    this.setState({ nodes: next })

    for (const n of next.filter((n) => n.trackId === node.trackId)) {
      this.enqueue(() => this.repo.putNode(n))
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
