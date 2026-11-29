import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EmptyState } from '@/ui/components/EmptyState'

describe('EmptyState', () => {
  it('展示标题、说明与行动按钮', () => {
    render(
      <EmptyState
        title="还没有工程"
        description="新建一个工程，把路线和节点记进来。"
        actionLabel="新建第一个工程"
        onAction={() => {}}
      />,
    )

    expect(screen.getByText('还没有工程')).toBeInTheDocument()
    expect(screen.getByText('新建一个工程，把路线和节点记进来。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新建第一个工程' })).toBeInTheDocument()
  })

  it('点击行动按钮时调用回调', async () => {
    const user = userEvent.setup()
    let clicked = false
    render(
      <EmptyState
        title="还没有工程"
        description="说明"
        actionLabel="新建第一个工程"
        onAction={() => {
          clicked = true
        }}
      />,
    )

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))

    expect(clicked).toBe(true)
  })
})
