import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('应用外壳', () => {
  it('渲染出项目栏', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByRole('navigation', { name: '工程列表' })).toBeInTheDocument()
  })

  it('渲染出泳道区', () => {
    const { container } = render(<App harness={createTestHarness()} />)

    expect(container.querySelector('.lanes')).toBeInTheDocument()
  })
})
