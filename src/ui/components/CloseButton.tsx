export interface CloseButtonProps {
  /** 无障碍名称，说明关闭的是哪一处，如「关闭解决说明」 */
  label: string
  onClick: () => void
  /** 额外类名 */
  className?: string
}

/**
 * 右上角关闭按钮。
 *
 * 用于浮层与抽屉内就地展开的表单，统一提供「×」关闭入口，
 * 避免用户只能填写才能退出。
 */
export function CloseButton({ label, onClick, className }: CloseButtonProps) {
  return (
    <button
      type="button"
      className={className ? `close-button ${className}` : 'close-button'}
      aria-label={label}
      onClick={onClick}
    >
      ×
    </button>
  )
}
