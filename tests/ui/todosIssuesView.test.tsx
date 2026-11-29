import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/** 建好一个含三个节点的路线并打开第一个节点的详情 */
async function setupWithDrawer(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  await user.click(screen.getByRole('button', { name: '新建路线' }))
  await user.type(screen.getByLabelText('路线名称'), '土建路线')
  await user.click(screen.getByRole('button', { name: '创建路线' }))

  await user.click(screen.getByRole('button', { name: '新建节点' }))
  await user.type(screen.getByLabelText('节点名称'), '基础验收')
  await user.click(screen.getByRole('button', { name: '创建节点' }))

  await user.click(screen.getByRole('button', { name: '基础验收' }))
  return harness
}

describe('代办与问题界面', () => {
  it('抽屉中展示代办区与问题区', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    const drawer = screen.getByRole('dialog', { name: '基础验收' })
    expect(drawer).toHaveTextContent('代办')
    expect(drawer).toHaveTextContent('问题')
  })

  it('新增代办后出现在代办列表中', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    expect(screen.getByText('复核测量记录')).toBeInTheDocument()
  })

  it('代办标题为空时提示标题不能为空', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '   ')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    expect(screen.getByText('标题不能为空')).toBeInTheDocument()
  })

  it('勾选代办后复选框变为选中', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    const checkbox = screen.getByRole('checkbox', { name: '复核测量记录' })
    await user.click(checkbox)

    expect(checkbox).toBeChecked()
  })

  it('删除代办后从列表中移除', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    await user.click(screen.getByRole('button', { name: '删除代办 复核测量记录' }))

    expect(screen.queryByText('复核测量记录')).not.toBeInTheDocument()
  })

  it('新增问题后出现在问题列表中', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))

    expect(screen.getByText('临时用电未接驳')).toBeInTheDocument()
  })

  it('标记解决后问题状态变为已解决并展示解决说明', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))

    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')
    await user.click(screen.getByRole('button', { name: '确认解决' }))

    expect(screen.getByRole('button', { name: '撤销解决' })).toBeInTheDocument()
    expect(screen.getByText('已由供电所接驳')).toBeInTheDocument()
  })

  it('解决说明为空时确认解决按钮禁用', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '标记解决' }))

    const confirm = screen.getByRole('button', { name: '确认解决' })
    expect(confirm).toBeDisabled()
    expect(confirm).toHaveAttribute('title', '解决说明不能为空')

    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')
    expect(confirm).toBeEnabled()
  })

  it('取消解决后问题仍未解决且不写入说明', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')

    await user.click(screen.getByRole('button', { name: '取消' }))

    expect(screen.getByRole('button', { name: '标记解决' })).toBeInTheDocument()
    expect(screen.queryByText('已由供电所接驳')).not.toBeInTheDocument()
  })

  it('已解决问题可同时编辑标题与解决说明', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')
    await user.click(screen.getByRole('button', { name: '确认解决' }))

    await user.click(screen.getByRole('button', { name: '编辑问题 临时用电未接驳' }))
    const titleInput = screen.getByLabelText('问题标题')
    await user.clear(titleInput)
    await user.type(titleInput, '临时用电已接驳')
    const resolutionInput = screen.getByLabelText('解决说明')
    await user.clear(resolutionInput)
    await user.type(resolutionInput, '已由供电所完成接驳')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('临时用电已接驳')).toBeInTheDocument()
    expect(screen.getByText('已由供电所完成接驳')).toBeInTheDocument()
  })

  it('已解决问题说明清空后保存提示错误且原说明不变', async () => {
    const user = userEvent.setup()
    const harness = await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')
    await user.click(screen.getByRole('button', { name: '确认解决' }))

    await user.click(screen.getByRole('button', { name: '编辑问题 临时用电未接驳' }))
    await user.clear(screen.getByLabelText('解决说明'))
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('解决说明不能为空')).toBeInTheDocument()
    expect(harness.getState().issues[0]?.resolution).toBe('已由供电所接驳')
  })

  it('未解决问题编辑时不显示解决说明字段', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '编辑问题 临时用电未接驳' }))

    expect(screen.getByLabelText('问题标题')).toBeInTheDocument()
    expect(screen.queryByLabelText('解决说明')).not.toBeInTheDocument()
  })

  it('撤销解决后回到未解决状态且保留解决说明', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))
    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.type(screen.getByLabelText('解决说明'), '已由供电所接驳')
    await user.click(screen.getByRole('button', { name: '确认解决' }))

    await user.click(screen.getByRole('button', { name: '撤销解决' }))

    expect(screen.getByRole('button', { name: '标记解决' })).toBeInTheDocument()
    expect(screen.getByText('已由供电所接驳')).toBeInTheDocument()
  })

  it('节点块上显示代办与问题计数', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    const block = document.querySelector('.node-block')
    expect(block).toHaveTextContent('代办 0/1')
    expect(block).toHaveTextContent('问题 0')
  })

  it('新增未完成代办后计数中的已完成数不变', async () => {
    const user = userEvent.setup()
    await setupWithDrawer(user)

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))
    await user.click(screen.getByRole('checkbox', { name: '复核测量记录' }))

    const block = document.querySelector('.node-block')
    expect(block).toHaveTextContent('代办 1/1')
  })
})
