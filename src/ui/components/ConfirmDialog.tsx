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
  /** 确认按钮文案，默认「确认删除」 */
  confirmLabel?: string
  /** 取消按钮文案，默认「取消删除」 */
  cancelLabel?: string
}

export function ConfirmDialog({
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel = '确认删除',
  cancelLabel = '取消删除',
}: ConfirmDialogProps) {
  return (
    <div className="confirm" role="dialog" aria-modal="true" aria-label={title}>
      <h2 className="confirm__title">{title}</h2>
      <p className="confirm__message">{message}</p>
      <div className="confirm__actions">
        <button type="button" className="button" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="button button--danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}
