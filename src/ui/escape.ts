import { useEffect } from 'react'

/**
 * Esc 关闭层级。
 *
 * 数值越大越先响应，保证「先关浮层，再关抽屉」。
 */
export const ESC_PRIORITY = {
  /** 侧栏浮层：齿轮面板、工程菜单 */
  menu: 40,
  /** 页面上的弹出层：名称表单、确认框、移动节点对话框 */
  dialog: 30,
  /** 整页视图：归档管理页 */
  page: 25,
  /** 抽屉内就地展开的表单：解决说明、编辑、新增、回退原因 */
  form: 20,
  /** 节点详情抽屉本体 */
  drawer: 10,
} as const

type Handler = {
  priority: number
  onClose: () => void
}

const handlers: Handler[] = []
let listening = false

function handleKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  let target: Handler | null = null
  for (const item of handlers) {
    if (!target || item.priority > target.priority) {
      target = item
    }
  }
  if (!target) return

  event.preventDefault()
  event.stopPropagation()
  target.onClose()
}

/**
 * 注册一个 Esc 关闭处理。
 *
 * 同一时刻可以注册多个处理，Esc 只作用于优先级最高的那个，
 * 避免在展开表单里按 Esc 时直接关掉整个抽屉。
 */
export function useEscapeClose(onClose: () => void, priority: number, active = true) {
  useEffect(() => {
    if (!active) return

    const handler: Handler = { priority, onClose }
    handlers.push(handler)

    if (!listening) {
      window.addEventListener('keydown', handleKeyDown, true)
      listening = true
    }

    return () => {
      const index = handlers.indexOf(handler)
      if (index >= 0) handlers.splice(index, 1)
      if (handlers.length === 0) {
        window.removeEventListener('keydown', handleKeyDown, true)
        listening = false
      }
    }
  }, [onClose, priority, active])
}
