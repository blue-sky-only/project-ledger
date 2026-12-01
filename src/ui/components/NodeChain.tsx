import type { Issue, Node, Todo } from '@/domain/types'
import { canDragNode } from '@/domain/structure'
import { isOverdue, overdueDays } from '@/domain/progress'

export interface NodeChainProps {
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  selectedNodeId: string | null
  /** 当前日期，格式 YYYY-MM-DD，用于逾期判定 */
  today: string
  onSelect: (nodeId: string) => void
  onMoveRequest: (nodeId: string) => void
}

/** 节点状态的中文名，用于无障碍标签 */
const STATUS_LABEL: Record<Node['status'], string> = {
  pending: '未开始',
  active: '进行中',
  completed: '已完成',
  recheck: '需重新确认',
}

/**
 * 路线内的节点链。
 *
 * 节点块横向串联，连接线表示推进链路。
 */
export function NodeChain({
  nodes,
  todos,
  issues,
  selectedNodeId,
  today,
  onSelect,
  onMoveRequest,
}: NodeChainProps) {
  const ordered = [...nodes].sort((a, b) => a.order - b.order)

  /** 方向键在路线内移动节点焦点 */
  function handleArrowKeys(event: React.KeyboardEvent<HTMLUListElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('.node-block__title'),
    )
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (current < 0) return

    const next = event.key === 'ArrowRight' ? current + 1 : current - 1
    if (next < 0 || next >= buttons.length) return

    event.preventDefault()
    buttons[next]?.focus()
  }

  return (
    <ul className="node-chain" role="list" onKeyDown={handleArrowKeys}>
      {ordered.map((node, index) => {
        const nodeTodos = todos.filter((t) => t.nodeId === node.id)
        const nodeIssues = issues.filter((i) => i.nodeId === node.id)
        const doneTodos = nodeTodos.filter((t) => t.done).length
        const openIssues = nodeIssues.filter((i) => i.status === 'open').length
        const draggable = canDragNode(node)
        const statusText = STATUS_LABEL[node.status]
        const overdue = isOverdue(node, today)
        const lateDays = overdueDays(node, today)

        return (
          <li key={node.id} className="node-chain__item">
            {index > 0 ? (
              <span
                className={
                  ordered[index - 1]?.status === 'completed' ? 'node-chain__pipe node-chain__pipe--done' : 'node-chain__pipe'
                }
                aria-hidden="true"
              />
            ) : null}

            <div
              className={`node-block node-block--${node.status}${
                node.id === selectedNodeId ? ' node-block--selected' : ''
              }`}
            >
              <div className="node-block__content">
                <div className="node-block__main">
                  {overdue ? <i className="node-block__overdue-dot" aria-hidden="true" /> : null}
                  <button
                    type="button"
                    className="node-block__title"
                    title={node.title}
                    onClick={() => onSelect(node.id)}
                    aria-describedby={`node-status-${node.id}`}
                  >
                    {node.title}
                  </button>
                  <span className="node-block__status" id={`node-status-${node.id}`}>
                    {statusText}
                  </span>
                </div>

                <div className="node-block__meta">
                  <span className="node-block__counts">
                    <span className="node-block__count">
                      代办 {doneTodos}/{nodeTodos.length}
                    </span>
                    <span
                      className={
                        openIssues > 0 ? 'node-block__count node-block__count--open' : 'node-block__count'
                      }
                    >
                      问题 {openIssues}
                    </span>
                  </span>

                  {draggable ? (
                    <button
                      type="button"
                      className="node-block__handle"
                      aria-label={`拖动 ${node.title}`}
                      onClick={() => onMoveRequest(node.id)}
                    >
                      ⠿
                    </button>
                  ) : null}
                </div>
              </div>

              {overdue ? <span className="node-block__overdue">已逾期 {lateDays} 天</span> : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
