import type { Issue, Node, Todo, Track } from '@/domain/types'
import { NodeChain } from './NodeChain'
import { TrackProgressBar } from './TrackProgressBar'

export interface TrackLanesProps {
  projectName: string
  tracks: readonly Track[]
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  selectedNodeId: string | null
  /** 当前日期，格式 YYYY-MM-DD，用于逾期判定 */
  today: string
  onCreateTrack: () => void
  onCreateNode: (trackId: string) => void
  onRenameTrack: (trackId: string) => void
  onDeleteTrack: (trackId: string) => void
  onSelectNode: (nodeId: string) => void
  onMoveRequest: (nodeId: string) => void
}

/**
 * 路线泳道区。
 *
 * 每条路线一行：标题、节点数、节点链。
 */
export function TrackLanes({
  projectName,
  tracks,
  nodes,
  todos,
  issues,
  selectedNodeId,
  today,
  onCreateTrack,
  onCreateNode,
  onRenameTrack,
  onDeleteTrack,
  onSelectNode,
  onMoveRequest,
}: TrackLanesProps) {
  return (
    <div className="lanes__inner">
      <header className="lanes__header">
        <h1 className="lanes__project-name">{projectName}</h1>
        <div className="lanes__header-actions">
          <button type="button" className="button button--primary" onClick={onCreateTrack}>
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
              <div className="track__actions">
                <button
                  type="button"
                  className="button button--small button--primary"
                  onClick={() => onCreateNode(track.id)}
                >
                  新建节点
                </button>
                <button
                  type="button"
                  className="button button--small button--quiet"
                  onClick={() => onRenameTrack(track.id)}
                >
                  重命名路线
                </button>
                <button
                  type="button"
                  className="button button--small button--quiet button--quiet-danger"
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
              </div>
            ) : (
              <>
                <NodeChain
                  nodes={trackNodes}
                  todos={todos}
                  issues={issues}
                  selectedNodeId={selectedNodeId}
                  today={today}
                  onSelect={onSelectNode}
                  onMoveRequest={onMoveRequest}
                />
                <TrackProgressBar nodes={trackNodes} />
              </>
            )}
          </section>
        )
      })}
    </div>
  )
}
