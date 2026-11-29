import type { Issue, Node, Todo, Track } from '@/domain/types'

export interface TrackLanesProps {
  projectName: string
  tracks: readonly Track[]
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  onCreateTrack: () => void
  onCreateNode: () => void
}

/**
 * 路线泳道区。
 *
 * 当前节点仅渲染骨架，完整的节点链与进度条在后续节点完善。
 */
export function TrackLanes({
  projectName,
  tracks,
  nodes,
  onCreateTrack,
  onCreateNode,
}: TrackLanesProps) {
  return (
    <div className="lanes__inner">
      <header className="lanes__header">
        <h1 className="lanes__project-name">{projectName}</h1>
        <div className="lanes__header-actions">
          <button type="button" className="button" onClick={onCreateTrack}>
            新建路线
          </button>
          <button type="button" className="button" onClick={onCreateNode}>
            新建节点
          </button>
        </div>
      </header>
      {tracks.map((track) => {
        const trackNodes = nodes.filter((node) => node.trackId === track.id)
        return (
          <section key={track.id} className="track" aria-label={track.name}>
            <h2 className="track__title">{track.name}</h2>
            <p className="track__count">{trackNodes.length} 个节点</p>
          </section>
        )
      })}
    </div>
  )
}
