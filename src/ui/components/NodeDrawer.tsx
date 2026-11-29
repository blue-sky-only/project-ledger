import { useEffect, useState } from 'react'
import type { Issue, Node, Todo } from '@/domain/types'

export interface NodeDrawerProps {
  node: Node
  todos: readonly Todo[]
  issues: readonly Issue[]
  onClose: () => void
  onUpdate: (patch: Partial<Pick<Node, 'title' | 'description' | 'owner' | 'dueDate'>>) => void
  onDelete: () => void
}

/**
 * 节点详情抽屉。
 *
 * 当前节点渲染标题、元信息与描述字段；
 * 代办、问题与操作按钮在后续节点完善。
 */
export function NodeDrawer({ node, onClose, onUpdate, onDelete }: NodeDrawerProps) {
  const [title, setTitle] = useState(node.title)
  const [owner, setOwner] = useState(node.owner ?? '')
  const [dueDate, setDueDate] = useState(node.dueDate ?? '')

  useEffect(() => {
    setTitle(node.title)
    setOwner(node.owner ?? '')
    setDueDate(node.dueDate ?? '')
  }, [node.id, node.title, node.owner, node.dueDate])

  return (
    <aside className="drawer" role="dialog" aria-modal="true" aria-label={node.title}>
      <header className="drawer__head">
        <h2 className="drawer__title">{node.title}</h2>
        <button type="button" className="drawer__close" aria-label="关闭详情" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="drawer__body">
        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-title">
            节点标题
          </label>
          <input
            id="drawer-title"
            className="drawer__input"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => onUpdate({ title })}
          />
        </div>

        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-owner">
            负责人
          </label>
          <input
            id="drawer-owner"
            className="drawer__input"
            type="text"
            value={owner}
            onChange={(event) => {
              setOwner(event.target.value)
              onUpdate({ owner: event.target.value })
            }}
          />
        </div>

        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-due">
            截止日期
          </label>
          <input
            id="drawer-due"
            className="drawer__input"
            type="date"
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value)
              onUpdate({ dueDate: event.target.value })
            }}
          />
        </div>
      </div>

      <footer className="drawer__foot">
        <button type="button" className="drawer__delete" onClick={onDelete}>
          删除节点
        </button>
      </footer>
    </aside>
  )
}
