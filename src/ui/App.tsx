import { useEffect, useState } from 'react'
import { db } from '@/data/db'
import { LedgerRepo } from '@/data/repo'
import { LedgerStore } from './store'
import { useLedgerState } from './useLedgerState'
import { EmptyState } from './components/EmptyState'
import { NameForm } from './components/NameForm'
import { ProjectRail } from './components/ProjectRail'
import { TrackLanes } from './components/TrackLanes'

export interface AppProps {
  /** 界面测试可注入自定义 store；运行时使用默认的本地数据 */
  harness?: LedgerStore
}

/** 正在录入名称的层级 */
type FormLevel = 'project' | 'track' | 'node' | null

export function App({ harness }: AppProps = {}) {
  const store = harness ?? defaultStore
  const state = useLedgerState(store)
  const [formLevel, setFormLevel] = useState<FormLevel>(null)

  useEffect(() => {
    if (!state.loaded) {
      void store.load()
    }
  }, [store, state.loaded])

  const selectedProject = state.projects.find((p) => p.id === state.selectedProjectId)
  const projectTracks = state.tracks.filter((t) => t.projectId === state.selectedProjectId)
  const hasNodes = state.nodes.some((n) => projectTracks.some((t) => t.id === n.trackId))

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
    const trackId = projectTracks[0]?.id
    if (!trackId) return { ok: false, error: '请先创建路线' }
    const result = store.createNode(trackId, name)
    if (result.ok) {
      setFormLevel(null)
      void store.flush()
    }
    return result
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
      return (
        <EmptyState
          title="还没有工程"
          description="新建一个工程，把路线和节点记进来。"
          actionLabel="新建第一个工程"
          onAction={() => setFormLevel('project')}
        />
      )
    }

    // 项目栏的「新建工程」在任何层级都可用，表单以浮层形式呈现。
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

    if (projectTracks.length === 0) {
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
      return (
        <EmptyState
          title="这条工程还没有路线"
          description="路线是一条并行推进的流水线。"
          actionLabel="新建路线"
          onAction={() => setFormLevel('track')}
        />
      )
    }

    if (!hasNodes) {
      if (formLevel === 'node') {
        return (
          <NameForm
            label="节点名称"
            submitLabel="创建节点"
            onSubmit={handleCreateNode}
            onCancel={() => setFormLevel(null)}
          />
        )
      }
      return (
        <EmptyState
          title="这条路线还没有节点"
          description="节点按先后顺序排列，代办和问题记在节点上。"
          actionLabel="新建节点"
          onAction={() => setFormLevel('node')}
        />
      )
    }

    return (
      <TrackLanes
        projectName={selectedProject?.name ?? ''}
        tracks={projectTracks}
        nodes={state.nodes}
        todos={state.todos}
        issues={state.issues}
        onCreateTrack={() => setFormLevel('track')}
        onCreateNode={() => setFormLevel('node')}
      />
    )
  }

  return (
    <div className="app">
      <ProjectRail
        projects={state.projects}
        selectedProjectId={state.selectedProjectId}
        onSelect={(projectId) => {
          store.selectProject(projectId)
          setFormLevel(null)
        }}
        onCreate={() => setFormLevel('project')}
      />

      <main className="lanes">{renderContent()}</main>
    </div>
  )
}

/** 运行时使用的默认 store，绑定本地 IndexedDB */
const defaultStore = new LedgerStore(new LedgerRepo(db))
