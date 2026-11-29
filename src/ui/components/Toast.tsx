import { useEffect } from 'react'

export interface ToastProps {
  /** 提示正文，为空时不渲染 */
  message: string | null
  /** 普通提示或错误提示 */
  tone?: 'info' | 'error'
  /** 关闭提示 */
  onDismiss: () => void
}

/** 普通提示停留时长 */
const INFO_TIMEOUT = 4000
/** 错误提示停留时长，比普通提示更久 */
const ERROR_TIMEOUT = 6000

/**
 * 操作提示浮层。
 *
 * 提示出现在视口底部，不占用侧栏空间；错误提示带关闭按钮并停留更久。
 */
export function Toast({ message, tone = 'info', onDismiss }: ToastProps) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(
      onDismiss,
      tone === 'error' ? ERROR_TIMEOUT : INFO_TIMEOUT,
    )
    return () => window.clearTimeout(timer)
  }, [message, tone, onDismiss])

  if (!message) return null

  return (
    <div className={`toast toast--${tone}`} role="status">
      <span className="toast__text">{message}</span>
      {tone === 'error' ? (
        <button
          type="button"
          className="toast__close"
          aria-label="关闭提示"
          onClick={onDismiss}
        >
          ×
        </button>
      ) : null}
    </div>
  )
}
