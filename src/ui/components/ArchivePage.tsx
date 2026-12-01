import { useEffect, useRef } from 'react'
import type { Node, Project, Track } from '@/domain/types'
import { ESC_PRIORITY, useEscapeClose } from '@/ui/escape'
import { CloseButton } from './CloseButton'
import { EmptyState } from './EmptyState'

export interface ArchivePageProps {
  /** 归档工程，按归档先后倒序 */
  projects: readonly Project[]
  /** 全部路线，用于统计每个工程的路线数 */
  tracks: readonly Track[]
  /** 全部节点，用于统计每个工程的节点数 */
  nodes: readonly Node[]
  /** 恢复归档工程 */
  onRestore: (projectId: string) => void
  /** 请求彻底删除归档工程，由页面层弹出二次确认 */
  onPurge: (projectId: string) => void
  /** 关闭归档页 */
  onClose: () => void
}

/**
 * 归档管理页。
 *
 * 全屏覆盖整个应用，列出已归档的工程。
 * 归档工程恢复前不可查看不可编辑，只能在这里恢复或彻底删除。
 */
export function ArchivePage({
  projects,
  tracks,
  nodes,
  onRestore,
  onPurge,
  onClose,
}: ArchivePageProps) {
  /** 标题元素，打开时接收焦点 */
  const titleRef = useRef<HTMLHeadingElement | null>(null)

  // Esc 关闭归档页。页内的确认框优先级更高，会先于本页关闭。
  useEscapeClose(onClose, ESC_PRIORITY.page)

  // 打开时把焦点移入标题，便于读屏用户直接进入归档列表。
  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  /** 每个工程的路线与节点数量 */
  function countsOf(projectId: string): { trackCount: number; nodeCount: number } {
    const trackIds = new Set(tracks.filter((t) => t.projectId === projectId).map((t) => t.id))
    return {
      trackCount: trackIds.size,
      nodeCount: nodes.filter((n) => trackIds.has(n.trackId)).length,
    }
  }

  return (
    <div className="archive-page" role="dialog" aria-modal="true" aria-label="归档工程">
      <CloseButton label="关闭归档页" className="archive-page__close" onClick={onClose} />

      <h1 className="archive-page__title" tabIndex={-1} ref={titleRef}>
        归档工程
      </h1>

      {projects.length === 0 ? (
        <EmptyState
          title="还没有归档的工程"
          description="做完了的工程可以归档到这里，随时恢复回来。"
        />
      ) : (
        <ul className="archive-page__list">
          {projects.map((project) => {
            const { trackCount, nodeCount } = countsOf(project.id)
            return (
              <li key={project.id} className="archive-page__item">
                <div className="archive-page__info">
                  <h2 className="archive-page__name">{project.name}</h2>
                  <p className="archive-page__meta">
                    归档于 {formatArchivedAt(project.archivedAt)} · {trackCount} 条路线 · {nodeCount} 个节点
                  </p>
                </div>

                <div className="archive-page__actions">
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={`恢复 ${project.name}`}
                    onClick={() => onRestore(project.id)}
                  >
                    恢复
                  </button>
                  <button
                    type="button"
                    className="button button--small button--danger"
                    aria-label={`彻底删除 ${project.name}`}
                    onClick={() => onPurge(project.id)}
                  >
                    彻底删除
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * 格式化归档时间，格式 YYYY-MM-DD HH:mm。
 *
 * 归档时间存的是 ISO 时间戳，按本地时区展示。
 */
function formatArchivedAt(archivedAt?: string): string {
  if (!archivedAt) return '未知时间'

  const date = new Date(archivedAt)
  if (Number.isNaN(date.getTime())) return '未知时间'

  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')

  return `${date.getFullYear()}-${month}-${day} ${hour}:${minute}`
}
