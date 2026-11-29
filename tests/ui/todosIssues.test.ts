import { describe, expect, it } from 'vitest'
import { LedgerStore } from '@/ui/store'
import { InMemoryRepo } from '@/ui/testHarness'

/** 建好一个含三个节点的路线 */
function setupTrack() {
  const store = new LedgerStore(new InMemoryRepo())
  store.createProject('滨江厂房改造')
  const projectId = store.getState().selectedProjectId ?? ''
  store.createTrack(projectId, '土建路线')
  const trackId = store.getState().tracks[0]?.id ?? ''
  store.createNode(trackId, '基础验收')
  store.createNode(trackId, '主体封顶')
  store.createNode(trackId, '设备进场')
  const nodeId = store.getState().nodes[0]?.id ?? ''
  return { store, trackId, nodeId }
}

describe('代办', () => {
  it('新增代办后出现在该节点的代办列表中', () => {
    const { store, nodeId } = setupTrack()

    const result = store.addTodo(nodeId, '复核测量记录')

    expect(result.ok).toBe(true)
    const todos = store.getState().todos.filter((t) => t.nodeId === nodeId)
    expect(todos.map((t) => t.title)).toEqual(['复核测量记录'])
  })

  it('代办标题为空时不创建并返回错误', () => {
    const { store, nodeId } = setupTrack()

    const result = store.addTodo(nodeId, '  ')

    expect(result.ok).toBe(false)
    expect(store.getState().todos).toHaveLength(0)
  })

  it('代办标题首尾空格被去除', () => {
    const { store, nodeId } = setupTrack()

    store.addTodo(nodeId, '  复核测量记录  ')

    expect(store.getState().todos[0]?.title).toBe('复核测量记录')
  })

  it('勾选代办后状态变为已完成', () => {
    const { store, nodeId } = setupTrack()
    store.addTodo(nodeId, '复核测量记录')
    const todoId = store.getState().todos[0]?.id ?? ''

    store.toggleTodo(todoId, true)

    expect(store.getState().todos[0]?.done).toBe(true)
  })

  it('取消勾选代办后状态变为未完成', () => {
    const { store, nodeId } = setupTrack()
    store.addTodo(nodeId, '复核测量记录')
    const todoId = store.getState().todos[0]?.id ?? ''
    store.toggleTodo(todoId, true)

    store.toggleTodo(todoId, false)

    expect(store.getState().todos[0]?.done).toBe(false)
  })

  it('删除代办后从列表中移除', () => {
    const { store, nodeId } = setupTrack()
    store.addTodo(nodeId, '复核测量记录')
    const todoId = store.getState().todos[0]?.id ?? ''

    store.removeTodo(todoId)

    expect(store.getState().todos).toHaveLength(0)
  })

  it('代办被持久化', async () => {
    const repo = new InMemoryRepo()
    const store = new LedgerStore(repo)
    store.createProject('工程')
    const projectId = store.getState().selectedProjectId ?? ''
    store.createTrack(projectId, '路线')
    const trackId = store.getState().tracks[0]?.id ?? ''
    store.createNode(trackId, '节点')
    const nodeId = store.getState().nodes[0]?.id ?? ''

    store.addTodo(nodeId, '复核测量记录')
    await store.flush()

    expect(await repo.listTodos(nodeId)).toHaveLength(1)
  })
})

describe('问题', () => {
  it('新增问题后状态为未解决', () => {
    const { store, nodeId } = setupTrack()

    const result = store.addIssue(nodeId, '临时用电未接驳')

    expect(result.ok).toBe(true)
    const issues = store.getState().issues.filter((i) => i.nodeId === nodeId)
    expect(issues[0]?.status).toBe('open')
  })

  it('问题标题为空时不创建并返回错误', () => {
    const { store, nodeId } = setupTrack()

    const result = store.addIssue(nodeId, '  ')

    expect(result.ok).toBe(false)
    expect(store.getState().issues).toHaveLength(0)
  })

  it('标记解决后状态变为已解决并记录解决说明', () => {
    const { store, nodeId } = setupTrack()
    store.addIssue(nodeId, '临时用电未接驳')
    const issueId = store.getState().issues[0]?.id ?? ''

    store.resolveIssue(issueId, '已由供电所接驳')

    const issue = store.getState().issues[0]
    expect(issue?.status).toBe('resolved')
    expect(issue?.resolution).toBe('已由供电所接驳')
  })

  it('撤销解决后回到未解决且解决说明保留', () => {
    const { store, nodeId } = setupTrack()
    store.addIssue(nodeId, '临时用电未接驳')
    const issueId = store.getState().issues[0]?.id ?? ''
    store.resolveIssue(issueId, '已由供电所接驳')

    store.reopenIssue(issueId)

    const issue = store.getState().issues[0]
    expect(issue?.status).toBe('open')
    expect(issue?.resolution).toBe('已由供电所接驳')
  })

  it('删除问题后从列表中移除', () => {
    const { store, nodeId } = setupTrack()
    store.addIssue(nodeId, '临时用电未接驳')
    const issueId = store.getState().issues[0]?.id ?? ''

    store.removeIssue(issueId)

    expect(store.getState().issues).toHaveLength(0)
  })

  it('问题被持久化', async () => {
    const repo = new InMemoryRepo()
    const store = new LedgerStore(repo)
    store.createProject('工程')
    const projectId = store.getState().selectedProjectId ?? ''
    store.createTrack(projectId, '路线')
    const trackId = store.getState().tracks[0]?.id ?? ''
    store.createNode(trackId, '节点')
    const nodeId = store.getState().nodes[0]?.id ?? ''

    store.addIssue(nodeId, '临时用电未接驳')
    await store.flush()

    expect(await repo.listIssues(nodeId)).toHaveLength(1)
  })
})

describe('隐式回退', () => {
  it('在已完成节点上新增未完成代办触发回退', () => {
    const { store, nodeId } = setupTrack()
    // 把节点标记为已完成
    store.markNodeCompleted(nodeId)

    store.addTodo(nodeId, '复核测量记录')

    const node = store.getState().nodes.find((n) => n.id === nodeId)
    expect(node?.status).toBe('active')
    expect(node?.rollbackReason).toContain('新增了未完成的代办')
  })

  it('在已完成节点上撤销问题解决触发回退', () => {
    const { store, nodeId } = setupTrack()
    store.addIssue(nodeId, '临时用电未接驳')
    const issueId = store.getState().issues[0]?.id ?? ''
    store.resolveIssue(issueId, '已处理')
    store.markNodeCompleted(nodeId)

    store.reopenIssue(issueId)

    const node = store.getState().nodes.find((n) => n.id === nodeId)
    expect(node?.status).toBe('active')
    expect(node?.rollbackReason).toContain('撤销了问题的解决')
  })

  it('在已完成节点上删除代办不触发回退', () => {
    const { store, nodeId } = setupTrack()
    store.addTodo(nodeId, '复核测量记录')
    const todoId = store.getState().todos[0]?.id ?? ''
    store.toggleTodo(todoId, true)
    // 代办已勾选，节点此时可正常完成。
    expect(store.markNodeCompleted(nodeId).ok).toBe(true)

    store.removeTodo(todoId)

    const node = store.getState().nodes.find((n) => n.id === nodeId)
    expect(node?.status).toBe('completed')
  })

  it('存在未完成代办时不能标记完成', () => {
    const { store, nodeId } = setupTrack()
    store.addTodo(nodeId, '复核测量记录')

    const result = store.markNodeCompleted(nodeId)

    expect(result.ok).toBe(false)
    expect(store.getState().nodes.find((n) => n.id === nodeId)?.status).toBe('active')
  })

  it('隐式回退后下游节点变为需重新确认', () => {
    const { store, nodeId } = setupTrack()
    const nodes = store.getState().nodes
    store.markNodeCompleted(nodeId)
    store.markNodeCompleted(nodes[1]?.id ?? '')

    store.addTodo(nodeId, '复核测量记录')

    const downstream = store.getState().nodes.find((n) => n.id === nodes[1]?.id)
    expect(downstream?.status).toBe('recheck')
  })
})
