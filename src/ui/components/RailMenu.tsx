import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ESC_PRIORITY, useEscapeClose } from '@/ui/escape'

/** 浮层锚点：元素或鼠标坐标 */
export type RailMenuAnchor =
  | { kind: 'element'; element: HTMLElement }
  | { kind: 'point'; x: number; y: number }

export interface RailMenuProps {
  /** 定位锚点 */
  anchor: RailMenuAnchor
  /** 相对锚点的展开方向：向右用于齿轮面板，向下用于菜单 */
  placement: 'right' | 'below'
  /** 无障碍标签 */
  label: string
  /** 关闭浮层 */
  onClose: () => void
  children: ReactNode
}

/** 浮层与视口边缘的最小间距 */
const MARGIN = 8

/** 面板内可聚焦的菜单项：普通菜单项与单选项都参与键盘导航 */
const FOCUSABLE_SELECTOR = '[role="menuitem"], [role="menuitemradio"]'

/**
 * 侧栏浮层容器。
 *
 * 挂在页面根节点上，按锚点定位并收进视口；点击外部、滚动或按 Esc 关闭。
 * 打开时焦点移入菜单项，关闭后焦点回到打开浮层的元素。
 */
export function RailMenu({ anchor, placement, label, onClose, children }: RailMenuProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  /** 打开浮层前的焦点，关闭后归还 */
  const restoreRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null
    return () => {
      restoreRef.current?.focus?.()
    }
  }, [])

  // Esc 关闭浮层，优先级高于对话框
  useEscapeClose(onClose, ESC_PRIORITY.menu)

  // 按锚点定位，并收进视口
  const place = useCallback(() => {
    const panel = panelRef.current
    if (!panel) return

    const width = panel.offsetWidth
    const height = panel.offsetHeight
    let left = MARGIN
    let top = MARGIN

    if (anchor.kind === 'point') {
      left = anchor.x
      top = anchor.y
    } else {
      const rect = anchor.element.getBoundingClientRect()
      if (placement === 'right') {
        // 面板贴在锚点右侧，并向上生长
        left = rect.right + 4
        top = rect.bottom - height
      } else {
        left = rect.left
        top = rect.bottom + 4
      }
    }

    const maxLeft = window.innerWidth - width - MARGIN
    const maxTop = window.innerHeight - height - MARGIN
    setPosition({
      left: Math.max(MARGIN, Math.min(left, maxLeft)),
      top: Math.max(MARGIN, Math.min(top, maxTop)),
    })
  }, [anchor, placement])

  useLayoutEffect(() => {
    place()
  }, [place])

  // 视口尺寸变化后重新定位，避免面板停留在旧位置而溢出屏幕
  useEffect(() => {
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [place])

  // 打开后焦点移入第一个可聚焦项
  useEffect(() => {
    const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
    first?.focus()
  }, [])

  // 点击浮层外部关闭。锚点元素本身不算外部，由它自己控制开合。
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if (anchor.kind === 'element' && anchor.element.contains(target)) return
      onClose()
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [anchor, onClose])

  // 页面滚动时关闭，避免锚点移位导致定位错乱
  useEffect(() => {
    window.addEventListener('scroll', onClose, true)
    return () => window.removeEventListener('scroll', onClose, true)
  }, [onClose])

  // 方向键在菜单项之间循环移动焦点
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const items = [
      ...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []),
    ]
    if (items.length === 0) return

    event.preventDefault()
    const index = items.indexOf(document.activeElement as HTMLElement)
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length
    items[next]?.focus()
  }

  return createPortal(
    <div
      ref={panelRef}
      className="rail-menu"
      role="menu"
      aria-label={label}
      style={{ left: position?.left ?? -9999, top: position?.top ?? -9999 }}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>,
    document.body,
  )
}
