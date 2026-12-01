import { useCallback, useEffect, useRef, useState } from 'react'
import { parseImportText, serializeBackup, type ProjectBundle } from '@/data/backup'
import { db } from '@/data/db'
import type { DirectoryHandleLike } from '@/data/directory'
import { nativeDirectoryPort, type DirectoryPort } from '@/data/directoryPort'
import { parseProjectFolder } from '@/data/folderImport'
import { useTheme } from './useTheme'
import { LedgerRepo } from '@/data/repo'
import { useDirectorySync } from './useDirectorySync'
import type { DirectorySyncStatus } from './directorySync'
import { LedgerStore } from './store'
import { useLedgerState } from './useLedgerState'
import { EmptyState } from './components/EmptyState'
import { NameForm } from './components/NameForm'
import { ArchivePage } from './components/ArchivePage'
import { ProjectRail } from './components/ProjectRail'
import { Toast } from './components/Toast'
import { TrackLanes } from './components/TrackLanes'
import { ConfirmDialog } from './components/ConfirmDialog'
import { NodeDrawer } from './components/NodeDrawer'
import { MoveNodeDialog } from './components/MoveNodeDialog'
import { ESC_PRIORITY, useEscapeClose } from './escape'

export interface AppProps {
  /** 界面测试可注入自定义 store；运行时使用默认的本地数据 */
  harness?: LedgerStore
  /** 界面测试可注入目录能力；运行时使用浏览器原生实现 */
  directory?: DirectoryPort
}

/** 正在录入名称的层级 */
type FormLevel = 'project' | 'track' | 'node' | null

/** 待重命名或待删除的对象 */
type PendingAction =
  | { kind: 'rename-project'; projectId: string }
  | { kind: 'rename-track'; trackId: string }
  | { kind: 'delete-project'; projectId: string }
  | { kind: 'delete-track'; trackId: string }
  | { kind: 'delete-node'; nodeId: string }
  | { kind: 'purge-project'; projectId: string }
  | { kind: 'move-node'; nodeId: string }
  | null

export function App({ harness, directory = nativeDirectoryPort }: AppProps = {}) {
  const store = harness ?? defaultStore
  const state = useLedgerState(store)
  const [formLevel, setFormLevel] = useState<FormLevel>(null)
  const [pending, setPending] = useState<PendingAction>(null)
  /** 新建节点的目标路线 */
  const [nodeTrackId, setNodeTrackId] = useState<string | null>(null)
  /** 待确认导入的备份内容 */
  const [importBundles, setImportBundles] = useState<ProjectBundle[] | null>(null)
  /** 操作提示：正文与语气 */
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(null)
  /** 当前绑定的项目根目录 */
  const [rootDirectory, setRootDirectory] = useState<DirectoryHandleLike | null>(null)
  /** 项目根目录的授权状态 */
  const [directoryPermission, setDirectoryPermission] = useState<
    PermissionState | 'unknown'
  >('unknown')
  /** 重新授权后触发一次同步 */
  const [directoryEpoch, setDirectoryEpoch] = useState(0)
  /** 从项目目录导入时待绑定的根目录 */
  const [importRoot, setImportRoot] = useState<DirectoryHandleLike | null>(null)
  /** 归档管理页是否展开 */
  const [archiveOpen, setArchiveOpen] = useState(false)

  /** 打开抽屉前的触发元素，抽屉关闭后焦点回到这里 */
  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const folderInputRef = useRef<HTMLInputElement | null>(null)

  const directorySupported = directory.supported()

  /** 主题偏好与切换 */
  const { preference: themePreference, changeTheme: handleChangeTheme } = useTheme()

  /** 记录普通操作提示 */
  const setDataMessage = useCallback((text: string | null) => {
    setMessage(text === null ? null : { text, tone: 'info' })
  }, [])

  /** 记录错误提示，停留更久并带关闭按钮 */
  const setDataError = useCallback((text: string) => {
    setMessage({ text, tone: 'error' })
  }, [])

  /** 关闭提示 */
  const dismissMessage = useCallback(() => setMessage(null), [])

  useEffect(() => {
    if (!state.loaded) {
      void store.load()
    }
  }, [store, state.loaded])

  // Esc 关闭详情抽屉。抽屉内展开的表单与页面上的弹出层优先级更高，先于抽屉响应。
  useEscapeClose(
    () => store.selectNode(null),
    ESC_PRIORITY.drawer,
    state.selectedNodeId !== null,
  )

  // 抽屉打开时把焦点移入，关闭时回到触发的节点块
  useEffect(() => {
    if (state.selectedNodeId) {
      const drawer = document.querySelector<HTMLElement>('.drawer')
      const firstField = drawer?.querySelector<HTMLElement>('.drawer__input')
      ;(firstField ?? drawer)?.focus()
    } else if (lastTriggerRef.current?.isConnected) {
      lastTriggerRef.current.focus()
    }
  }, [state.selectedNodeId])

  // 恢复上次绑定的项目根目录，并检查授权状态
  useEffect(() => {
    if (!directorySupported) return
    let cancelled = false

    void (async () => {
      const stored = await directory.loadRoot()
      if (cancelled || !stored) return

      setRootDirectory(stored)
      const status = await directory.queryPermission(stored)
      if (cancelled) return

      setDirectoryPermission(status)
      if (status !== 'granted') {
        setDataError('项目目录需要重新授权后才能自动写入')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [directory, directorySupported])

  const handleDirectoryStatus = useCallback((status: DirectorySyncStatus) => {
    if (status.kind === 'permission') {
      setDirectoryPermission('prompt')
      setDataError('项目目录需要重新授权后才能自动写入')
    } else if (status.kind === 'error') {
      setDataError(status.message ?? '写入项目目录失败')
    }
  }, [])

  // 数据变更后自动写入项目目录
  useDirectorySync(store, rootDirectory, handleDirectoryStatus, directoryEpoch)

  const selectedProject = state.projects.find((p) => p.id === state.selectedProjectId)
  const selectedNode = state.nodes.find((n) => n.id === state.selectedNodeId)
  const movingNode =
    pending?.kind === 'move-node' ? state.nodes.find((n) => n.id === pending.nodeId) : undefined
  const projectTracks = state.tracks.filter((t) => t.projectId === state.selectedProjectId)

  /** 绑定并保存项目根目录 */
  async function adoptRoot(handle: DirectoryHandleLike): Promise<PermissionState> {
    setRootDirectory(handle)
    await directory.saveRoot(handle)

    const status = await directory.queryPermission(handle)
    setDirectoryPermission(status)
    setDirectoryEpoch((value) => value + 1)
    return status
  }

  /**
   * 绑定项目根目录。
   *
   * 本机还没有任何工程时顺带扫描目录：发现工程数据就直接进入导入确认，
   * 避免绑定目录后界面仍然空白。已有工程时不做任何覆盖，保留手动导入入口。
   * 返回是否已进入导入流程。
   */
  async function bindRoot(handle: DirectoryHandleLike): Promise<boolean> {
    const status = await adoptRoot(handle)
    const granted = status === 'granted'
    setDataMessage(granted ? '已绑定项目目录' : '项目目录需要授权后才能自动写入')

    if (!granted || state.projects.length > 0) return false

    const result = await directory.scan(handle)
    if (result.bundles.length === 0) {
      if (result.errors.length > 0) {
        setDataError(`导入失败：${result.errors[0]}`)
      }
      return false
    }

    setImportRoot(handle)
    setImportBundles(result.bundles)
    if (result.errors.length > 0) {
      setDataError(`有 ${result.errors.length} 个工程目录无法读取，已跳过`)
    } else {
      setDataMessage(null)
    }
    return true
  }

  /** 新建工程前，首次使用时提示选择项目目录 */
  async function handleStartCreateProject() {
    if (directorySupported && !rootDirectory) {
      const handle = await directory.pickRoot()
      if (handle && (await bindRoot(handle))) return
    }

    setFormLevel('project')
  }

  async function handleSelectDirectory() {
    const handle = await directory.pickRoot()
    if (!handle) return

    await bindRoot(handle)
  }

  async function handleReauthorizeDirectory() {
    if (!rootDirectory) return

    const status = await directory.requestPermission(rootDirectory)
    setDirectoryPermission(status)

    if (status === 'granted') {
      setDirectoryEpoch((value) => value + 1)
      setDataMessage('项目目录已授权')
    } else {
      setDataError('未获得项目目录写入权限')
    }
  }

  /** 扫描项目目录并进入导入确认 */
  async function handleImportDirectory() {
    const handle = await directory.pickRoot()
    if (!handle) return

    let status = await directory.queryPermission(handle)
    if (status !== 'granted') {
      status = await directory.requestPermission(handle)
    }
    if (status !== 'granted') {
      setDataError('未获得项目目录读取权限')
      return
    }

    const result = await directory.scan(handle)
    if (result.bundles.length === 0) {
      setDataError(result.errors[0] ? `导入失败：${result.errors[0]}` : '目录中没有找到工程数据')
      return
    }

    setImportRoot(handle)
    setImportBundles(result.bundles)
    if (result.errors.length > 0) {
      setDataError(`有 ${result.errors.length} 个工程目录无法读取，已跳过`)
    } else {
      setDataMessage(null)
    }
  }

  /** 导出全量备份为 JSON 文件 */
  function handleExportBackup() {
    try {
      const text = serializeBackup(state)
      const blob = new Blob([text], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `project-ledger-backup-${today()}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setDataMessage('已导出备份')
    } catch {
      setDataError('导出失败，请检查浏览器是否允许下载文件')
    }
  }

  /** 读取项目文件夹并进入确认流程 */
  async function handleImportFolder(files: readonly File[]) {
    const result = await parseProjectFolder(files)
    if (result.bundles.length === 0) {
      setDataError(
        result.errors[0] ? `导入失败：${result.errors[0]}` : '文件夹中没有找到工程数据',
      )
      return
    }

    setImportRoot(null)
    setImportBundles(result.bundles)
    if (result.errors.length > 0) {
      setDataError(`有 ${result.errors.length} 个工程文件无法读取，已跳过`)
    } else {
      setDataMessage(null)
    }
  }

  /** 读取备份或单个工程文件并进入确认流程 */
  async function handleImportBackup(file: File) {
    try {
      const bundles = parseImportText(await file.text())
      setDataMessage(null)
      setImportBundles(bundles)
    } catch (error) {
      setDataError(error instanceof Error ? error.message : '导入失败，请检查备份文件')
    }
  }

  /** 确认后用备份整体替换本机数据 */
  async function handleConfirmImport() {
    if (!importBundles) return

    const bundles = importBundles
    const sourceRoot = importRoot
    setImportBundles(null)
    setImportRoot(null)

    try {
      await store.importBundles(bundles)
      if (sourceRoot) {
        const status = await adoptRoot(sourceRoot)
        setDataMessage(status === 'granted' ? '已导入并绑定项目目录' : '已导入备份')
      } else {
        setDataMessage('已导入备份')
      }
    } catch {
      setDataError('导入失败，数据未写入浏览器存储')
    }
  }

  function handleCreateProject(name: string) {
    const result = store.createProject(name)
    if (result.ok) {
      setFormLevel(null)
      void store.flush()
    }
    return result
  }

  function handleCreateTrack(name: string) {
    if (!state.selectedProjectId) return { ok: false, error: '请先选择工程' }
    const result = store.createTrack(state.selectedProjectId, name)
    if (result.ok) {
      setFormLevel(null)
      void store.flush()
    }
    return result
  }

  function handleCreateNode(name: string) {
    const trackId = nodeTrackId ?? projectTracks[0]?.id
    if (!trackId) return { ok: false, error: '请先创建路线' }
    const result = store.createNode(trackId, name)
    if (result.ok) {
      setFormLevel(null)
      setNodeTrackId(null)
      void store.flush()
    }
    return result
  }

  function handleRenameProject(name: string) {
    if (pending?.kind !== 'rename-project') return { ok: false, error: '没有待重命名的工程' }
    const result = store.renameProject(pending.projectId, name)
    if (result.ok) {
      setPending(null)
      void store.flush()
    }
    return result
  }

  function handleRenameTrack(name: string) {
    if (pending?.kind !== 'rename-track') return { ok: false, error: '没有待重命名的路线' }
    const result = store.renameTrack(pending.trackId, name)
    if (result.ok) {
      setPending(null)
      void store.flush()
    }
    return result
  }

  function handleConfirmDelete() {
    if (!pending) return

    if (pending.kind === 'delete-project') {
      store.deleteProject(pending.projectId)
    } else if (pending.kind === 'delete-track') {
      store.deleteTrack(pending.trackId)
    } else if (pending.kind === 'delete-node') {
      store.deleteNode(pending.nodeId)
    } else if (pending.kind === 'purge-project') {
      handlePurgeProject(pending.projectId)
    }

    setPending(null)
    void store.flush()
  }

  function handleMoveNode(position: 'before' | 'after', targetId: string) {
    if (pending?.kind !== 'move-node') return
    store.moveNode(pending.nodeId, position, targetId)
    setPending(null)
    void store.flush()
  }

  /** 归档工程，工程离开项目栏但数据完整保留 */
  function handleArchiveProject(projectId: string) {
    const project = state.projects.find((p) => p.id === projectId)
    const result = store.archiveProject(projectId)
    if (!result.ok) {
      setDataError(result.error ?? '归档失败')
      return
    }
    setDataMessage(`已归档「${project?.name ?? ''}」`)
    void store.flush()
  }

  /** 恢复归档工程，工程回到项目栏末尾 */
  function handleRestoreProject(projectId: string) {
    const project = state.archivedProjects.find((p) => p.id === projectId)
    const result = store.restoreProject(projectId)
    if (!result.ok) {
      setDataError(result.error ?? '恢复失败')
      return
    }
    setDataMessage(`已恢复「${project?.name ?? ''}」`)
    void store.flush()
  }

  /** 彻底删除归档工程，此操作不可撤销 */
  function handlePurgeProject(projectId: string) {
    const project = state.archivedProjects.find((p) => p.id === projectId)
    const result = store.purgeProject(projectId)
    if (!result.ok) {
      setDataError(result.error ?? '彻底删除失败')
      return
    }
    setDataMessage(`已彻底删除「${project?.name ?? ''}」`)
    void store.flush()
  }

  /** 当前待确认删除的对象的说明文案 */
  function deleteMessage(): {
    title: string
    message: string
    confirmLabel?: string
    cancelLabel?: string
  } | null {
    if (!pending) return null

    if (pending.kind === 'purge-project') {
      const project = state.archivedProjects.find((p) => p.id === pending.projectId)
      if (!project) return null
      const trackIds = state.tracks.filter((t) => t.projectId === project.id).map((t) => t.id)
      const nodeCount = state.nodes.filter((n) => trackIds.includes(n.trackId)).length
      return {
        title: `彻底删除「${project.name}」`,
        message: `彻底删除「${project.name}」将同时删除 ${trackIds.length} 条路线、${nodeCount} 个节点，此操作不可撤销。`,
        confirmLabel: '彻底删除',
        cancelLabel: '取消删除',
      }
    }

    if (pending.kind === 'delete-project') {
      const project = state.projects.find((p) => p.id === pending.projectId)
      if (!project) return null
      const trackIds = state.tracks.filter((t) => t.projectId === project.id).map((t) => t.id)
      const nodeCount = state.nodes.filter((n) => trackIds.includes(n.trackId)).length
      return {
        title: `删除「${project.name}」`,
        message: `删除「${project.name}」将同时删除 ${trackIds.length} 条路线、${nodeCount} 个节点，此操作不可撤销。`,
      }
    }

    if (pending.kind === 'delete-track') {
      const track = state.tracks.find((t) => t.id === pending.trackId)
      if (!track) return null
      const nodeCount = state.nodes.filter((n) => n.trackId === track.id).length
      return {
        title: `删除「${track.name}」`,
        message: `删除「${track.name}」将同时删除 ${nodeCount} 个节点，此操作不可撤销。`,
      }
    }

    if (pending.kind === 'delete-node') {
      const node = state.nodes.find((n) => n.id === pending.nodeId)
      if (!node) return null
      const todoCount = state.todos.filter((t) => t.nodeId === node.id).length
      const issueCount = state.issues.filter((i) => i.nodeId === node.id).length
      return {
        title: `删除节点「${node.title}」`,
        message: `删除节点「${node.title}」将同时删除 ${todoCount} 项代办、${issueCount} 个问题，此操作不可撤销。`,
      }
    }

    return null
  }

  function renderContent() {
    if (state.projects.length === 0) {
      if (formLevel === 'project') {
        return (
          <NameForm
            label="工程名称"
            submitLabel="创建工程"
            onSubmit={handleCreateProject}
            onCancel={() => setFormLevel(null)}
          />
        )
      }
      // 全部工程都归档时，空状态说明去向，而不是笼统说「还没有工程」。
      const allArchived = state.archivedProjects.length > 0

      return (
        <EmptyState
          title={allArchived ? '没有进行中的工程' : '还没有工程'}
          description={
            allArchived
              ? `全部 ${state.archivedProjects.length} 个工程已归档，可在设置中查看。`
              : '新建一个工程，把路线和节点记进来。'
          }
          actionLabel="新建第一个工程"
          onAction={() => {
            void handleStartCreateProject()
          }}
          extra={
            <div className="empty-state__imports">
              <button
                type="button"
                className="button button--small"
                onClick={() => backupInputRef.current?.click()}
              >
                导入备份文件
              </button>
              {directorySupported ? (
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    void handleImportDirectory()
                  }}
                >
                  导入项目目录
                </button>
              ) : (
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => folderInputRef.current?.click()}
                >
                  导入项目文件夹
                </button>
              )}
            </div>
          }
        />
      )
    }

    // 项目栏的「新建工程」在任何层级都可用。
    if (formLevel === 'project') {
      return (
        <NameForm
          label="工程名称"
          submitLabel="创建工程"
          onSubmit={handleCreateProject}
          onCancel={() => setFormLevel(null)}
        />
      )
    }

    if (pending?.kind === 'rename-project') {
      return (
        <NameForm
          label="工程名称"
          submitLabel="保存"
          onSubmit={handleRenameProject}
          onCancel={() => setPending(null)}
        />
      )
    }

    if (pending?.kind === 'rename-track') {
      return (
        <NameForm
          label="路线名称"
          submitLabel="保存"
          onSubmit={handleRenameTrack}
          onCancel={() => setPending(null)}
        />
      )
    }

    // 新建路线表单在有路线与无路线时都要可渲染。
    if (formLevel === 'track') {
      return (
        <NameForm
          label="路线名称"
          submitLabel="创建路线"
          onSubmit={handleCreateTrack}
          onCancel={() => setFormLevel(null)}
        />
      )
    }

    if (projectTracks.length === 0) {
      return (
        <EmptyState
          title="这条工程还没有路线"
          description="路线是一条并行推进的流水线。"
          actionLabel="新建路线"
          onAction={() => setFormLevel('track')}
        />
      )
    }

    // 节点空状态在路线行内呈现，此处直接渲染泳道区。
    return (
      <TrackLanes
        projectName={selectedProject?.name ?? ''}
        tracks={projectTracks}
        nodes={state.nodes}
        todos={state.todos}
        issues={state.issues}
        selectedNodeId={state.selectedNodeId}
        today={today()}
        onCreateTrack={() => setFormLevel('track')}
        onCreateNode={(trackId) => {
          setNodeTrackId(trackId)
          setFormLevel('node')
        }}
        onRenameTrack={(trackId) => setPending({ kind: 'rename-track', trackId })}
        onDeleteTrack={(trackId) => setPending({ kind: 'delete-track', trackId })}
        onSelectNode={(nodeId) => {
          // 记住触发元素，抽屉关闭后焦点回到这里。
          lastTriggerRef.current = document.activeElement as HTMLElement | null
          store.selectNode(nodeId)
        }}
        onMoveRequest={(nodeId) => setPending({ kind: 'move-node', nodeId })}
      />
    )
  }
  const confirm = deleteMessage()
  const importTotals = importBundles
    ? importBundles.reduce(
        (totals, bundle) => ({
          projects: totals.projects + 1,
          tracks: totals.tracks + bundle.tracks.length,
          nodes: totals.nodes + bundle.nodes.length,
        }),
        { projects: 0, tracks: 0, nodes: 0 },
      )
    : null

  return (
    <div className="app">
      <ProjectRail
        projects={state.projects}
        selectedProjectId={state.selectedProjectId}
        onSelect={(projectId) => {
          store.selectProject(projectId)
          setFormLevel(null)
          setPending(null)
        }}
        onCreate={() => {
          void handleStartCreateProject()
        }}
        onRename={(projectId) => setPending({ kind: 'rename-project', projectId })}
        onArchive={(projectId) => handleArchiveProject(projectId)}
        onDelete={(projectId) => setPending({ kind: 'delete-project', projectId })}
        archivedCount={state.archivedProjects.length}
        onOpenArchive={() => setArchiveOpen(true)}
        onExportBackup={handleExportBackup}
        onRequestImportBackup={() => backupInputRef.current?.click()}
        onRequestFolderImport={() => folderInputRef.current?.click()}
        directorySupported={directorySupported}
        directoryName={rootDirectory?.name ?? null}
        directoryPermission={directoryPermission}
        onSelectDirectory={() => {
          void handleSelectDirectory()
        }}
        onReauthorizeDirectory={() => {
          void handleReauthorizeDirectory()
        }}
        onImportDirectory={() => {
          void handleImportDirectory()
        }}
        themePreference={themePreference}
        onChangeTheme={handleChangeTheme}
        onMoveProject={(projectId, targetIndex) => {
          store.moveProject(projectId, targetIndex)
          void store.flush()
        }}
        onShiftProject={(projectId, offset) => {
          const result = store.shiftProject(projectId, offset)
          if (result.ok) void store.flush()
          return result
        }}
      />

      <main className="lanes">{renderContent()}</main>

      {archiveOpen ? (
        <ArchivePage
          projects={state.archivedProjects}
          tracks={state.tracks}
          nodes={state.nodes}
          onRestore={(projectId) => handleRestoreProject(projectId)}
          onPurge={(projectId) => setPending({ kind: 'purge-project', projectId })}
          onClose={() => setArchiveOpen(false)}
        />
      ) : null}

      <Toast
        message={message?.text ?? null}
        tone={message?.tone ?? 'info'}
        onDismiss={dismissMessage}
      />

      {selectedNode ? (
        <NodeDrawer
          node={selectedNode}
          todos={state.todos.filter((t) => t.nodeId === selectedNode.id)}
          issues={state.issues.filter((i) => i.nodeId === selectedNode.id)}
          rollbackReason={selectedNode.rollbackReason}
          onClose={() => store.selectNode(null)}
          onUpdate={(patch) => {
            store.updateNode(selectedNode.id, patch)
            void store.flush()
          }}
          onDelete={() => setPending({ kind: 'delete-node', nodeId: selectedNode.id })}
          onAddTodo={(title) => {
            const result = store.addTodo(selectedNode.id, title)
            void store.flush()
            return result
          }}
          onUpdateTodo={(todoId, title) => {
            const result = store.updateTodo(todoId, title)
            void store.flush()
            return result
          }}
          onToggleTodo={(todoId, done) => {
            store.toggleTodo(todoId, done)
            void store.flush()
          }}
          onRemoveTodo={(todoId) => {
            store.removeTodo(todoId)
            void store.flush()
          }}
          onAddIssue={(title) => {
            const result = store.addIssue(selectedNode.id, title)
            void store.flush()
            return result
          }}
          onUpdateIssue={(issueId, title, resolution) => {
            const result = store.updateIssue(issueId, title, resolution)
            void store.flush()
            return result
          }}
          onResolveIssue={(issueId, resolution) => {
            const result = store.resolveIssue(issueId, resolution)
            void store.flush()
            return result
          }}
          onReopenIssue={(issueId) => {
            store.reopenIssue(issueId)
            void store.flush()
          }}
          onRemoveIssue={(issueId) => {
            store.removeIssue(issueId)
            void store.flush()
          }}
          onComplete={() => {
            const result = store.markNodeCompleted(selectedNode.id)
            void store.flush()
            return result
          }}
          onConfirmComplete={() => {
            store.confirmNodeCompleted(selectedNode.id)
            void store.flush()
          }}
          onRollback={(reason) => {
            const result = store.rollbackNode(selectedNode.id, reason)
            void store.flush()
            return result
          }}
        />
      ) : null}

      {movingNode ? (
        <MoveNodeDialog
          node={movingNode}
          siblings={state.nodes.filter((n) => n.trackId === movingNode.trackId)}
          onMove={handleMoveNode}
          onCancel={() => setPending(null)}
        />
      ) : null}

      {formLevel === 'node' ? (
        <div className="overlay">
          <NameForm
            label="节点名称"
            submitLabel="创建节点"
            onSubmit={handleCreateNode}
            onCancel={() => {
              setFormLevel(null)
              setNodeTrackId(null)
            }}
          />
        </div>
      ) : null}

      {importBundles && importTotals ? (
        <ConfirmDialog
          title="导入备份"
          message={`将用备份中的 ${importTotals.projects} 个工程、${importTotals.tracks} 条路线、${importTotals.nodes} 个节点替换当前本机数据，此操作不可撤销。`}
          confirmLabel="确认导入"
          cancelLabel="取消"
          onConfirm={() => {
            void handleConfirmImport()
          }}
          onCancel={() => {
            setImportBundles(null)
            setImportRoot(null)
          }}
        />
      ) : confirm ? (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          cancelLabel={confirm.cancelLabel}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPending(null)}
        />
      ) : null}

      <input
        ref={backupInputRef}
        className="hidden-file-input"
        type="file"
        accept=".json,application/json"
        aria-label="选择备份文件"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) {
            void handleImportBackup(file)
          }
          event.target.value = ''
        }}
      />
      <input
        ref={(element) => {
          folderInputRef.current = element
          if (element) {
            element.setAttribute('webkitdirectory', '')
            element.setAttribute('directory', '')
          }
        }}
        className="hidden-file-input"
        type="file"
        multiple
        aria-label="选择项目文件夹"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          void handleImportFolder(files)
        }}
      />
    </div>
  )
}

/** 运行时使用的默认 store，绑定本地 IndexedDB */
const defaultStore = new LedgerStore(new LedgerRepo(db))

/** 当前日期，格式 YYYY-MM-DD（本地日历日） */
function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}
