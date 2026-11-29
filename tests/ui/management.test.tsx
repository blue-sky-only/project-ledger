import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/** 建好一个工程并返回渲染结果 */
async function setupWithProject(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  const view = render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  return { harness, view }
}

describe('项目与路线管理', () => {
  describe('路线', () => {
    it('新建路线后泳道区出现该路线', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      expect(screen.getByRole('heading', { name: '土建路线' })).toBeInTheDocument()
    })

    it('已有路线时可以继续新建第二条路线', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      // 泳道区的「新建路线」应能再次打开表单。
      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '设备路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      expect(screen.getByRole('heading', { name: '土建路线' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '设备路线' })).toBeInTheDocument()
    })

    it('有路线但无节点时路线仍然可见，节点空状态在路线内', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      // 路线行可见
      expect(screen.getByRole('heading', { name: '土建路线' })).toBeInTheDocument()
      // 节点空状态在路线行内呈现
      expect(screen.getByText('这条路线还没有节点')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '新建节点' })).toBeInTheDocument()
    })

    it('重命名路线后标题更新', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '重命名路线' }))
      const input = screen.getByLabelText('路线名称')
      await user.clear(input)
      await user.type(input, '主体路线')
      await user.click(screen.getByRole('button', { name: '保存' }))

      expect(screen.getByRole('heading', { name: '主体路线' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: '土建路线' })).not.toBeInTheDocument()
    })

    it('删除路线前弹出确认且文案含节点数量', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '删除路线' }))

      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent('将同时删除 0 个节点')
    })

    it('取消删除确认后路线仍在', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '删除路线' }))
      await user.click(screen.getByRole('button', { name: '取消删除' }))

      expect(screen.getByRole('heading', { name: '土建路线' })).toBeInTheDocument()
    })

    it('确认删除后路线消失', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '删除路线' }))
      await user.click(screen.getByRole('button', { name: '确认删除' }))

      expect(screen.queryByRole('heading', { name: '土建路线' })).not.toBeInTheDocument()
    })
  })

  describe('工程', () => {
    it('重命名工程后项目栏更新', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
      await user.click(screen.getByRole('menuitem', { name: '重命名工程' }))
      const input = screen.getByLabelText('工程名称')
      await user.clear(input)
      await user.type(input, '滨江厂房二期')
      await user.click(screen.getByRole('button', { name: '保存' }))

      expect(screen.getByRole('button', { name: '滨江厂房二期' })).toBeInTheDocument()
    })

    it('删除工程前弹出确认且文案含路线与节点数量', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
      await user.click(screen.getByRole('menuitem', { name: '删除工程' }))

      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent('将同时删除 1 条路线、0 个节点')
    })

    it('取消删除确认后工程仍在', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
      await user.click(screen.getByRole('menuitem', { name: '删除工程' }))
      await user.click(screen.getByRole('button', { name: '取消删除' }))

      expect(screen.getByRole('button', { name: '滨江厂房改造' })).toBeInTheDocument()
    })

    it('确认删除后工程及其路线消失', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '新建路线' }))
      await user.type(screen.getByLabelText('路线名称'), '土建路线')
      await user.click(screen.getByRole('button', { name: '创建路线' }))

      await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
      await user.click(screen.getByRole('menuitem', { name: '删除工程' }))
      await user.click(screen.getByRole('button', { name: '确认删除' }))

      expect(screen.queryByRole('button', { name: '滨江厂房改造' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: '土建路线' })).not.toBeInTheDocument()
      expect(screen.getByText('还没有工程')).toBeInTheDocument()
    })

    it('删除确认文案包含此操作不可撤销', async () => {
      const user = userEvent.setup()
      await setupWithProject(user)

      await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
      await user.click(screen.getByRole('menuitem', { name: '删除工程' }))

      expect(screen.getByText(/此操作不可撤销/)).toBeInTheDocument()
    })
  })
})
