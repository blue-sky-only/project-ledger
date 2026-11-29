import type { Node } from '@/domain/types'
import { ESC_PRIORITY, useEscapeClose } from '@/ui/escape'
import { CloseButton } from './CloseButton'

export interface MoveNodeDialogProps {
  node: Node
  /** 同一路线内的全部节点 */
  siblings: readonly Node[]
  onMove: (position: 'before' | 'after', targetId: string) => void
  onCancel: () => void
}

/**
 * 移动节点对话框。
 *
 * 提供拖拽排序的键盘可达路径：
 * 选择目标节点与落点（前 / 后）即可完成移动。
 */
export function MoveNodeDialog({ node, siblings, onMove, onCancel }: MoveNodeDialogProps) {
  const others = siblings.filter((n) => n.id !== node.id)

  // Esc 关闭对话框，不移动节点。
  useEscapeClose(onCancel, ESC_PRIORITY.dialog)

  return (
    <div className="confirm" role="dialog" aria-modal="true" aria-label="移动节点">
      <CloseButton label="关闭移动节点对话框" onClick={onCancel} />
      <h2 className="confirm__title">移动节点</h2>
      <p className="confirm__message">
        选择「{node.title}」的移动位置。仅未开始的节点可以移动。
      </p>

      <ul className="move-list">
        {others.map((target) => (
          <li key={target.id} className="move-list__item">
            <span className="move-list__name">{target.title}</span>
            <span className="move-list__actions">
              <button
                type="button"
                className="button button--small"
                onClick={() => onMove('before', target.id)}
              >
                移到「{target.title}」之前
              </button>
              <button
                type="button"
                className="button button--small"
                onClick={() => onMove('after', target.id)}
              >
                移到「{target.title}」之后
              </button>
            </span>
          </li>
        ))}
      </ul>

      <div className="confirm__actions">
        <button type="button" className="button" onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  )
}
