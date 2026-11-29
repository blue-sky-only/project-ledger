import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('操作提示浮层', () => {
  it('没有提示时不渲染浮层', () => {
    const { container } = render(<App harness={createTestHarness()} />)

    expect(container.querySelector('.toast')).toBeNull()
  })

  it('导入无效备份时在浮层给出错误提示', async () => {
    const user = userEvent.setup()
    const { container } = render(<App harness={createTestHarness()} />)

    const file = new File(['{'], 'broken.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('选择备份文件'), file)

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('文件不是有效的 JSON')
    expect(container.querySelector('.toast')).not.toBeNull()
  })

  it('错误提示可手动关闭', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    const file = new File(['{'], 'broken.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('选择备份文件'), file)
    await screen.findByRole('status')

    await user.click(screen.getByRole('button', { name: '关闭提示' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
