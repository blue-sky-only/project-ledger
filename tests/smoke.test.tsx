import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { App } from '@/ui/App'

describe('应用外壳', () => {
  it('渲染出应用主标题', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: '工程项目推进台账' })).toBeInTheDocument()
  })
})
