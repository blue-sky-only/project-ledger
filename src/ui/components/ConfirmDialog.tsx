/**
 * 二次确认对话框。
 *
 * 用于删除工程、路线与节点。确认文案须说明将连带删除什么，
 * 并告知此操作不可撤销。
 */
export interface ConfirmDialogProps {
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ title, message, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <div className="confirm" role="dialog" aria-modal="true" aria-label={title}>
      <h2 className="confirm__title">{title}</h2>
      <p className="confirm__message">{message}</p>
      <div className="confirm__actions">
        <button type="button" className="button" onClick={onCancel}>
          取消删除
        </button>
        <button type="button" className="button button--danger" onClick={onConfirm}>
          确认删除
        </button>
      </div>
    </div>
  )
}
