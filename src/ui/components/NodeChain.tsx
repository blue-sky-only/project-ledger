import type { Issue, Node, Todo } from '@/domain/types'
import { canDragNode } from '@/domain/structure'

export interface NodeChainProps {
  nodes: readonly Node[]
  todos: readonly Todo[]
  issues: readonly Issue[]
  selectedNodeId: string | null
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
  onSelect,
  onMoveRequest,
}: NodeChainProps) {
  const ordered = [...nodes].sort((a, b) => a.order - b.order)

  return (
    <ul className="node-chain" role="list">
      {ordered.map((node, index) => {
        const nodeTodos = todos.filter((t) => t.nodeId === node.id)
        const nodeIssues = issues.filter((i) => i.nodeId === node.id)
        const doneTodos = nodeTodos.filter((t) => t.done).length
        const openIssues = nodeIssues.filter((i) => i.status === 'open').length
        const draggable = canDragNode(node)
        const statusText = STATUS_LABEL[node.status]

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
              <button
                type="button"
                className="node-block__title"
                onClick={() => onSelect(node.id)}
                aria-describedby={`node-status-${node.id}`}
              >
                {node.title}
              </button>
              <span className="node-block__status" id={`node-status-${node.id}`}>
                {statusText}
              </span>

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
          </li>
        )
      })}
    </ul>
  )
}
