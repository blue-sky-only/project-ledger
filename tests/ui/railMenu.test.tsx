import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { RailMenu } from '@/ui/components/RailMenu'

/** 以鼠标坐标为锚点的浮层 */
function PointMenu({ onClose }: { onClose: () => void }) {
  return (
    <RailMenu
      anchor={{ kind: 'point', x: 40, y: 40 }}
      placement="below"
      label="测试菜单"
      onClose={onClose}
    >
      <button type="button" role="menuitem">
        第一项
      </button>
      <button type="button" role="menuitem">
        第二项
      </button>
    </RailMenu>
  )
}

/** 以元素为锚点的浮层 */
function ElementMenu({ onClose }: { onClose: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <div>
      <button type="button" ref={setAnchor}>
        触发按钮
      </button>
      {anchor ? (
        <RailMenu
          anchor={{ kind: 'element', element: anchor }}
          placement="right"
          label="元素菜单"
          onClose={onClose}
        >
          <button type="button" role="menuitem">
            菜单项
          </button>
        </RailMenu>
      ) : null}
    </div>
  )
}

describe('通用浮层', () => {
  it('渲染菜单并带无障碍标签', () => {
    render(<PointMenu onClose={() => {}} />)

    expect(screen.getByRole('menu', { name: '测试菜单' })).toBeInTheDocument()
  })

  it('以元素为锚点时也能渲染', () => {
    render(<ElementMenu onClose={() => {}} />)

    expect(screen.getByRole('menu', { name: '元素菜单' })).toBeInTheDocument()
  })

  it('打开后焦点移入第一个菜单项', () => {
    render(<PointMenu onClose={() => {}} />)

    expect(screen.getByRole('menuitem', { name: '第一项' })).toHaveFocus()
  })

  it('按 Esc 关闭', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<PointMenu onClose={onClose} />)

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalled()
  })

  it('点击菜单外部关闭', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <div>
        <button type="button">外部按钮</button>
        <PointMenu onClose={onClose} />
      </div>,
    )

    await user.click(screen.getByRole('button', { name: '外部按钮' }))

    expect(onClose).toHaveBeenCalled()
  })

  it('方向键在菜单项之间循环移动焦点', async () => {
    const user = userEvent.setup()
    render(<PointMenu onClose={() => {}} />)

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: '第二项' })).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: '第一项' })).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: '第二项' })).toHaveFocus()
  })

  it('视口尺寸变化后重新定位，不溢出屏幕', async () => {
    // jsdom 没有真实布局，手动给出锚点位置与面板高度
    const anchorRect = {
      top: 700,
      bottom: 720,
      left: 0,
      right: 40,
      width: 40,
      height: 20,
      x: 0,
      y: 700,
      toJSON: () => ({}),
    }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(anchorRect)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300)

    render(<ElementMenu onClose={() => {}} />)

    const panel = screen.getByRole('menu', { name: '元素菜单' })
    // 面板贴锚点向上生长，初始位置为 720 - 300 = 420
    expect(panel.style.top).toBe('420px')

    // 视口缩小后面板必须重新收进屏幕
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 300,
    })
    window.dispatchEvent(new Event('resize'))

    await waitFor(() => expect(panel.style.top).toBe('8px'))
  })
})
