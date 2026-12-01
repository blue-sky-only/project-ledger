import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import type { LedgerStore } from '@/ui/store'

/**
 * 等待 App 挂载时的初始加载完成。
 *
 * 挂载后 App 会异步读取一次数据，加载结果会整体替换工程列表，
 * 交互必须等加载结束后再做，否则刚做出的调整会被加载结果覆盖。
 */
async function waitForLoaded(harness: LedgerStore): Promise<void> {
  await waitFor(() => {
    expect(harness.getState().loaded).toBe(true)
  })
}

/**
 * 给工程项伪造位置。
 *
 * jsdom 不做布局，getBoundingClientRect 恒返回零值，
 * 拖拽落点计算需要真实的高度，这里按工程顺序伪造固定高度。
 */
function stubEntryRects(): () => void {
  const original = Element.prototype.getBoundingClientRect

  Element.prototype.getBoundingClientRect = function (this: Element) {
    const element = this as HTMLElement
    const order = Number(element.dataset.projectOrder ?? '0')
    const top = order * 40
    return {
      x: 0,
      y: top,
      top,
      bottom: top + 40,
      left: 0,
      right: 200,
      width: 200,
      height: 40,
      toJSON: () => ({}),
    } as DOMRect
  }

  return () => {
    Element.prototype.getBoundingClientRect = original
  }
}

describe('工程列表拖拽排序', () => {
  const restores: Array<() => void> = []

  afterEach(() => {
    while (restores.length > 0) restores.pop()?.()
  })

  it('拖动手柄把工程拖到目标位置', async () => {
    restores.push(stubEntryRects())
    const harness = createTestHarness()
    harness.createProject('甲工程')
    harness.createProject('乙工程')
    await harness.flush()

    render(<App harness={harness} />)
    await waitForLoaded(harness)

    const handle = screen.getByRole('button', { name: '拖动 甲工程' })
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 70 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 70 })

    await harness.flush()

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['乙工程', '甲工程'])
  })

  it('拖拽中途取消不改变顺序', async () => {
    restores.push(stubEntryRects())
    const harness = createTestHarness()
    harness.createProject('甲工程')
    harness.createProject('乙工程')
    await harness.flush()

    render(<App harness={harness} />)
    await waitForLoaded(harness)

    const handle = screen.getByRole('button', { name: '拖动 甲工程' })
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 70 })
    fireEvent.pointerCancel(handle, { pointerId: 1 })

    await harness.flush()

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['甲工程', '乙工程'])
  })
})
