import type { Issue, Node, Todo, Track } from '@/domain/types'

export interface TrackLanesProps {
  projectName: string
  tracks: readonly Track[]
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  onCreateTrack: () => void
  onCreateNode: (trackId: string) => void
  onRenameTrack: (trackId: string) => void
  onDeleteTrack: (trackId: string) => void
}

/**
 * 路线泳道区。
 *
 * 当前节点渲染路线骨架与路线管理入口，
 * 完整的节点链与进度条在后续节点完善。
 */
export function TrackLanes({
  projectName,
  tracks,
  nodes,
  onCreateTrack,
  onCreateNode,
  onRenameTrack,
  onDeleteTrack,
}: TrackLanesProps) {
  return (
    <div className="lanes__inner">
      <header className="lanes__header">
        <h1 className="lanes__project-name">{projectName}</h1>
        <div className="lanes__header-actions">
          <button type="button" className="button" onClick={onCreateTrack}>
            新建路线
          </button>
        </div>
      </header>
      {tracks.map((track) => {
        const trackNodes = nodes.filter((node) => node.trackId === track.id)
        return (
          <section key={track.id} className="track" aria-label={track.name}>
            <div className="track__head">
              <h2 className="track__title">{track.name}</h2>
              <span className="track__count">{trackNodes.length} 个节点</span>
              <div className="track__actions">
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => onRenameTrack(track.id)}
                >
                  重命名路线
                </button>
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => onDeleteTrack(track.id)}
                >
                  删除路线
                </button>
              </div>
            </div>
            {trackNodes.length === 0 ? (
              <div className="track__empty">
                <p className="track__empty-title">这条路线还没有节点</p>
                <p className="track__empty-description">
                  节点按先后顺序排列，代办和问题记在节点上。
                </p>
                <button
                  type="button"
                  className="button"
                  onClick={() => onCreateNode(track.id)}
                >
                  新建节点
                </button>
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}
