import { describe, expect, it } from 'vitest'
import type { Node, Project, Track } from '@/domain/types'
import { LedgerStore } from '@/ui/store'
import { InMemoryRepo } from '@/ui/testHarness'

describe('LedgerStore', () => {
  it('初始状态为空', () => {
    const store = new LedgerStore(new InMemoryRepo())

    expect(store.getState().projects).toEqual([])
    expect(store.getState().tracks).toEqual([])
    expect(store.getState().selectedProjectId).toBeNull()
  })

  describe('新建工程', () => {
    it('创建后工程出现在列表中且被选中', () => {
      const store = new LedgerStore(new InMemoryRepo())

      store.createProject('滨江厂房改造')

      const state = store.getState()
      expect(state.projects.map((p) => p.name)).toEqual(['滨江厂房改造'])
      expect(state.selectedProjectId).not.toBeNull()
    })

    it('工程名为空白时不创建并返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())

      const result = store.createProject('   ')

      expect(result.ok).toBe(false)
      expect(store.getState().projects).toHaveLength(0)
    })

    it('工程名首尾空格被去除', () => {
      const store = new LedgerStore(new InMemoryRepo())

      store.createProject('  滨江厂房改造  ')

      expect(store.getState().projects[0]?.name).toBe('滨江厂房改造')
    })

    it('创建工程时没有选中项时自动选中新工程', () => {
      const store = new LedgerStore(new InMemoryRepo())

      store.createProject('滨江厂房改造')

      expect(store.getState().selectedProjectId).toBe(store.getState().projects[0]?.id)
    })

    it('新建工程后切换到新工程', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')

      store.createProject('工程二')

      const state = store.getState()
      expect(state.selectedProjectId).toBe(state.projects[1]?.id)
    })
  })

  describe('切换工程', () => {
    it('选中指定工程', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')

      const first = store.getState().projects[0]
      store.selectProject(first?.id ?? null)

      expect(store.getState().selectedProjectId).toBe(first?.id)
    })

    it('切换工程时清空选中的节点', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.selectNode('某个节点')

      store.selectProject(store.getState().projects[0]?.id ?? null)

      expect(store.getState().selectedNodeId).toBeNull()
    })
  })

  describe('新建路线与节点', () => {
    it('创建路线后路线出现在指定工程下', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''

      store.createTrack(projectId, '土建路线')

      const state = store.getState()
      expect(state.tracks.map((t) => t.name)).toEqual(['土建路线'])
      expect(state.tracks[0]?.projectId).toBe(projectId)
    })

    it('路线名为空白时不创建并返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''

      const result = store.createTrack(projectId, '  ')

      expect(result.ok).toBe(false)
      expect(store.getState().tracks).toHaveLength(0)
    })

    it('创建节点后节点出现在指定路线下', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''

      store.createNode(trackId, '基础验收')

      const state = store.getState()
      expect(state.nodes.map((n) => n.title)).toEqual(['基础验收'])
      expect(state.nodes[0]?.trackId).toBe(trackId)
    })

    it('节点名为空白时不创建并返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''

      const result = store.createNode(trackId, ' ')

      expect(result.ok).toBe(false)
      expect(store.getState().nodes).toHaveLength(0)
    })

    it('新节点插入到推进点之后', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''

      store.createNode(trackId, '基础验收')
      store.createNode(trackId, '主体封顶')

      const nodes = store.getState().nodes
      expect(nodes.map((n) => n.title)).toEqual(['基础验收', '主体封顶'])
    })
  })

  describe('节点操作', () => {
    /** 建好一个工程、一条路线、三个节点 */
    function setupTrack() {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''
      store.createNode(trackId, '基础验收')
      store.createNode(trackId, '主体封顶')
      store.createNode(trackId, '设备进场')
      return { store, trackId }
    }

    it('更新节点标题', () => {
      const { store } = setupTrack()
      const nodeId = store.getState().nodes[0]?.id ?? ''

      const result = store.updateNode(nodeId, { title: '基础复验' })

      expect(result.ok).toBe(true)
      expect(store.getState().nodes[0]?.title).toBe('基础复验')
    })

    it('标题为空时拒绝更新', () => {
      const { store } = setupTrack()
      const nodeId = store.getState().nodes[0]?.id ?? ''

      const result = store.updateNode(nodeId, { title: '  ' })

      expect(result.ok).toBe(false)
      expect(store.getState().nodes[0]?.title).toBe('基础验收')
    })

    it('更新负责人与截止日期', () => {
      const { store } = setupTrack()
      const nodeId = store.getState().nodes[0]?.id ?? ''

      store.updateNode(nodeId, { owner: '王工', dueDate: '2026-11-30' })

      expect(store.getState().nodes[0]?.owner).toBe('王工')
      expect(store.getState().nodes[0]?.dueDate).toBe('2026-11-30')
    })

    it('删除节点后节点从状态中移除', () => {
      const { store } = setupTrack()
      const nodeId = store.getState().nodes[0]?.id ?? ''

      store.deleteNode(nodeId)

      expect(store.getState().nodes).toHaveLength(2)
    })

    it('删除推进点后其后第一个节点接管推进点', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''
      store.createNode(trackId, '基础验收')
      store.createNode(trackId, '主体封顶')
      store.createNode(trackId, '设备进场')

      const activeId = store.getState().nodes.find((n) => n.status === 'active')?.id ?? ''
      store.deleteNode(activeId)

      const remaining = store
        .getState()
        .nodes.filter((n) => n.trackId === trackId)
        .sort((a, b) => a.order - b.order)

      expect(remaining.map((n) => n.title)).toEqual(['主体封顶', '设备进场'])
      expect(remaining.map((n) => n.order)).toEqual([0, 1])
      expect(remaining[0]?.status).toBe('active')
      expect(remaining[1]?.status).toBe('pending')
    })

    it('删除节点后的顺序与状态被持久化', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''
      store.createNode(trackId, '基础验收')
      store.createNode(trackId, '主体封顶')
      store.createNode(trackId, '设备进场')

      const activeId = store.getState().nodes.find((n) => n.status === 'active')?.id ?? ''
      store.deleteNode(activeId)
      await store.flush()

      const persisted = (await repo.listNodes(trackId)).sort((a, b) => a.order - b.order)
      expect(persisted.map((n) => n.order)).toEqual([0, 1])
      expect(persisted[0]?.status).toBe('active')
    })

    it('移动节点改变顺序', () => {
      const { store } = setupTrack()
      const nodes = store.getState().nodes
      const source = nodes[2]?.id ?? ''
      const target = nodes[1]?.id ?? ''

      store.moveNode(source, 'before', target)

      const titles = store
        .getState()
        .nodes.filter((n) => n.trackId === nodes[0]?.trackId)
        .sort((a, b) => a.order - b.order)
        .map((n) => n.title)

      expect(titles).toEqual(['基础验收', '设备进场', '主体封顶'])
    })

    it('移动节点后 order 为稠密整数', () => {
      const { store } = setupTrack()
      const nodes = store.getState().nodes

      store.moveNode(nodes[2]?.id ?? '', 'before', nodes[1]?.id ?? '')

      const orders = store
        .getState()
        .nodes.filter((n) => n.trackId === nodes[0]?.trackId)
        .sort((a, b) => a.order - b.order)
        .map((n) => n.order)

      expect(orders).toEqual([0, 1, 2])
    })

    it('移动后顺序被持久化', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''
      store.createNode(trackId, '基础验收')
      store.createNode(trackId, '主体封顶')
      store.createNode(trackId, '设备进场')

      const nodes = store.getState().nodes
      store.moveNode(nodes[2]?.id ?? '', 'before', nodes[1]?.id ?? '')
      await store.flush()

      const persisted = await repo.listNodes(trackId)
      const titles = persisted.sort((a, b) => a.order - b.order).map((n) => n.title)
      expect(titles).toEqual(['基础验收', '设备进场', '主体封顶'])
    })

    it('已推进过的节点不可移动', () => {
      const { store } = setupTrack()
      const nodes = store.getState().nodes

      const result = store.moveNode(nodes[0]?.id ?? '', 'before', nodes[2]?.id ?? '')

      expect(result.ok).toBe(false)
      expect(store.getState().nodes.map((n) => n.title)).toEqual([
        '基础验收',
        '主体封顶',
        '设备进场',
      ])
    })
  })

  describe('订阅', () => {    it('状态变化时通知订阅者', () => {
      const store = new LedgerStore(new InMemoryRepo())
      let notified = 0
      store.subscribe(() => {
        notified += 1
      })

      store.createProject('滨江厂房改造')

      expect(notified).toBeGreaterThan(0)
    })

    it('取消订阅后不再收到通知', () => {
      const store = new LedgerStore(new InMemoryRepo())
      let notified = 0
      const unsubscribe = store.subscribe(() => {
        notified += 1
      })

      unsubscribe()
      store.createProject('滨江厂房改造')

      expect(notified).toBe(0)
    })
  })

  describe('删除路线与工程', () => {
    it('删除路线后同工程剩余路线的 order 保持稠密并持久化', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '路线一')
      store.createTrack(projectId, '路线二')
      store.createTrack(projectId, '路线三')

      const second = store.getState().tracks.filter((t) => t.projectId === projectId)[1]
      store.deleteTrack(second?.id ?? '')
      await store.flush()

      const persisted = await repo.listTracks(projectId)
      expect(persisted.map((t) => [t.name, t.order])).toEqual([
        ['路线一', 0],
        ['路线三', 1],
      ])
    })

    it('删除当前工程后自动选中剩余的第一个工程', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')

      const firstId = store.getState().projects[0]?.id ?? ''
      store.selectProject(firstId)
      store.deleteProject(firstId)

      const remaining = store.getState().projects
      expect(remaining).toHaveLength(1)
      expect(store.getState().selectedProjectId).toBe(remaining[0]?.id)
    })
  })

  describe('代办与问题', () => {
    function setupWithNode() {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('滨江厂房改造')
      const projectId = store.getState().selectedProjectId ?? ''
      store.createTrack(projectId, '土建路线')
      const trackId = store.getState().tracks[0]?.id ?? ''
      store.createNode(trackId, '基础验收')
      const nodeId = store.getState().nodes[0]?.id ?? ''
      return { repo, store, nodeId }
    }

    it('修改代办标题', () => {
      const { store, nodeId } = setupWithNode()
      store.addTodo(nodeId, '复核测量记录')
      const todoId = store.getState().todos[0]?.id ?? ''

      const result = store.updateTodo(todoId, '复核地基检测报告')

      expect(result.ok).toBe(true)
      expect(store.getState().todos[0]?.title).toBe('复核地基检测报告')
    })

    it('代办标题为空时拒绝修改', () => {
      const { store, nodeId } = setupWithNode()
      store.addTodo(nodeId, '复核测量记录')
      const todoId = store.getState().todos[0]?.id ?? ''

      const result = store.updateTodo(todoId, '   ')

      expect(result.ok).toBe(false)
      expect(store.getState().todos[0]?.title).toBe('复核测量记录')
    })

    it('修改代办标题后持久化', async () => {
      const { repo, store, nodeId } = setupWithNode()
      store.addTodo(nodeId, '复核测量记录')
      const todoId = store.getState().todos[0]?.id ?? ''

      store.updateTodo(todoId, '复核地基检测报告')
      await store.flush()

      const persisted = await repo.listTodos(nodeId)
      expect(persisted[0]?.title).toBe('复核地基检测报告')
    })

    it('修改问题标题', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''

      const result = store.updateIssue(issueId, '临时用电已接驳')

      expect(result.ok).toBe(true)
      expect(store.getState().issues[0]?.title).toBe('临时用电已接驳')
    })

    it('问题标题为空时拒绝修改', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''

      const result = store.updateIssue(issueId, ' ')

      expect(result.ok).toBe(false)
      expect(store.getState().issues[0]?.title).toBe('临时用电未接驳')
    })

    it('编辑已完成节点的代办标题不触发回退', () => {
      const { store, nodeId } = setupWithNode()
      store.addTodo(nodeId, '复核测量记录')
      const todoId = store.getState().todos[0]?.id ?? ''
      store.toggleTodo(todoId, true)
      store.markNodeCompleted(nodeId)
      expect(store.getState().nodes[0]?.status).toBe('completed')

      store.updateTodo(todoId, '复核地基检测报告')

      expect(store.getState().nodes[0]?.status).toBe('completed')
    })

    it('编辑已完成节点的问题标题不触发回退', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已由供电所接驳')
      store.markNodeCompleted(nodeId)
      expect(store.getState().nodes[0]?.status).toBe('completed')

      store.updateIssue(issueId, '临时用电已接驳')

      expect(store.getState().nodes[0]?.status).toBe('completed')
    })

    it('解决说明为空时不能标记解决', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''

      const result = store.resolveIssue(issueId, '   ')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('解决说明不能为空')
      expect(store.getState().issues[0]?.status).toBe('open')
    })

    it('解决说明首尾空格被去除', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''

      store.resolveIssue(issueId, '  已由供电所接驳  ')

      expect(store.getState().issues[0]?.resolution).toBe('已由供电所接驳')
    })

    it('空说明不会清空已有解决说明', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')

      const result = store.resolveIssue(issueId, '')

      expect(result.ok).toBe(false)
      expect(store.getState().issues[0]?.resolution).toBe('已处理')
    })

    it('编辑已解决问题的标题与说明', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')

      const result = store.updateIssue(issueId, '临时用电已接驳', '已由供电所完成接驳')

      expect(result.ok).toBe(true)
      expect(store.getState().issues[0]?.title).toBe('临时用电已接驳')
      expect(store.getState().issues[0]?.resolution).toBe('已由供电所完成接驳')
    })

    it('只改标题时保留解决说明', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')

      store.updateIssue(issueId, '临时用电已接驳')

      expect(store.getState().issues[0]?.resolution).toBe('已处理')
    })

    it('编辑时说明为空则拒绝且标题不变', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')

      const result = store.updateIssue(issueId, '临时用电已接驳', '   ')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('解决说明不能为空')
      expect(store.getState().issues[0]?.title).toBe('临时用电未接驳')
      expect(store.getState().issues[0]?.resolution).toBe('已处理')
    })

    it('编辑已解决问题的解决说明不触发回退', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')
      store.markNodeCompleted(nodeId)
      expect(store.getState().nodes[0]?.status).toBe('completed')

      store.updateIssue(issueId, '临时用电未接驳', '补充处理细节')

      expect(store.getState().nodes[0]?.status).toBe('completed')
    })

    it('重复标记解决不触发回退', () => {
      const { store, nodeId } = setupWithNode()
      store.addIssue(nodeId, '临时用电未接驳')
      const issueId = store.getState().issues[0]?.id ?? ''
      store.resolveIssue(issueId, '已处理')
      store.markNodeCompleted(nodeId)
      expect(store.getState().nodes[0]?.status).toBe('completed')

      store.resolveIssue(issueId, '补充处理细节')

      expect(store.getState().nodes[0]?.status).toBe('completed')
    })
  })

  describe('工程目录', () => {
    it('记录工程目录名并持久化', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('滨江厂房改造')
      const projectId = store.getState().projects[0]?.id ?? ''

      const result = store.setProjectDirectoryName(projectId, '滨江厂房改造')

      expect(result.ok).toBe(true)
      expect(store.getState().projects[0]?.directoryName).toBe('滨江厂房改造')
      await store.flush()
      expect((await repo.getProject(projectId))?.directoryName).toBe('滨江厂房改造')
    })

    it('目录名为空时拒绝', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('滨江厂房改造')
      const projectId = store.getState().projects[0]?.id ?? ''

      const result = store.setProjectDirectoryName(projectId, '  ')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('目录名不能为空')
      expect(store.getState().projects[0]?.directoryName).toBeUndefined()
    })
  })

  describe('备份导入', () => {
    const project: Project = {
      id: 'p-import',
      name: '导入工程',
      order: 0,
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    }
    const track: Track = {
      id: 't-import',
      projectId: project.id,
      name: '导入路线',
      order: 0,
      createdAt: '2026-11-29T00:00:00.000Z',
    }
    const node: Node = {
      id: 'n-import',
      trackId: track.id,
      title: '导入节点',
      status: 'active',
      awaitingConfirm: false,
      order: 0,
      createdAt: '2026-11-29T00:00:00.000Z',
    }

    it('导入备份后替换本机数据', async () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('旧工程')
      await store.flush()

      await store.importBundles([
        { project, tracks: [track], nodes: [node], todos: [], issues: [] },
      ])

      const state = store.getState()
      expect(state.projects.map((p) => p.name)).toEqual(['导入工程'])
      expect(state.tracks.map((t) => t.id)).toEqual(['t-import'])
      expect(state.nodes.map((n) => n.id)).toEqual(['n-import'])
      expect(state.selectedProjectId).toBe('p-import')
    })

    it('导入空备份后清空全部数据', async () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('旧工程')
      await store.flush()

      await store.importBundles([])

      const state = store.getState()
      expect(state.projects).toEqual([])
      expect(state.tracks).toEqual([])
      expect(state.nodes).toEqual([])
      expect(state.selectedProjectId).toBeNull()
    })
  })

  describe('持久化', () => {
    it('创建的工程被写入仓储', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)

      store.createProject('滨江厂房改造')
      await store.flush()

      expect(await repo.listProjects()).toHaveLength(1)
    })

    it('并发 flush 时写入保持调用顺序，慢写入不会覆盖后续修改', async () => {
      // 第一次写入故意变慢，模拟 IndexedDB 事务尚未完成的情况。
      class SlowFirstRepo extends InMemoryRepo {
        private first = true

        override async putProject(project: Project): Promise<void> {
          if (this.first) {
            this.first = false
            await new Promise((resolve) => setTimeout(resolve, 30))
          }
          await super.putProject(project)
        }
      }

      const repo = new SlowFirstRepo()
      const store = new LedgerStore(repo)

      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''

      const first = store.flush()
      store.renameProject(projectId, '工程二')
      const second = store.flush()

      await Promise.all([first, second])

      expect((await repo.getProject(projectId))?.name).toBe('工程二')
    })
  })

  describe('工程排序', () => {
    /** 记录工程写入次数的仓储，用于断言顺序未变化时不落盘 */
    class CountingRepo extends InMemoryRepo {
      /** 工程写入次数 */
      projectWrites = 0

      override async putProject(project: Project): Promise<void> {
        this.projectWrites += 1
        await super.putProject(project)
      }
    }

    it('新建工程落在末尾', () => {
      const store = new LedgerStore(new InMemoryRepo())

      store.createProject('工程一')
      store.createProject('工程二')

      expect(store.getState().projects.map((project) => [project.name, project.order])).toEqual([
        ['工程一', 0],
        ['工程二', 1],
      ])
    })

    it('moveProject 把工程移到目标下标并落盘', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      store.createProject('工程二')
      store.createProject('工程三')
      await store.flush()

      const first = store.getState().projects[0]
      const result = store.moveProject(first?.id ?? '', 2)
      await store.flush()

      expect(result.ok).toBe(true)
      expect(store.getState().projects.map((project) => project.name)).toEqual([
        '工程二',
        '工程三',
        '工程一',
      ])
      expect((await repo.getProject(first?.id ?? ''))?.order).toBe(2)
    })

    it('moveProject 目标工程不存在时返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')

      const result = store.moveProject('不存在的工程', 0)

      expect(result.ok).toBe(false)
      expect(result.error).toBe('工程不存在')
    })

    it('moveProject 移到原位时不写盘', async () => {
      const repo = new CountingRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      store.createProject('工程二')
      await store.flush()

      const writesBefore = repo.projectWrites
      const second = store.getState().projects[1]
      const result = store.moveProject(second?.id ?? '', 1)
      await store.flush()

      expect(result.ok).toBe(true)
      expect(repo.projectWrites).toBe(writesBefore)
      expect(store.getState().projects.map((project) => project.name)).toEqual([
        '工程一',
        '工程二',
      ])
    })

    it('shiftProject 向上向下移动一位', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')
      store.createProject('工程三')

      const first = store.getState().projects[0]
      store.shiftProject(first?.id ?? '', 1)
      expect(store.getState().projects.map((project) => project.name)).toEqual([
        '工程二',
        '工程一',
        '工程三',
      ])

      const second = store.getState().projects[1]
      store.shiftProject(second?.id ?? '', -1)
      expect(store.getState().projects.map((project) => project.name)).toEqual([
        '工程一',
        '工程二',
        '工程三',
      ])
    })

    it('shiftProject 在边界不移动并返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')

      const first = store.getState().projects[0]
      const last = store.getState().projects[1]

      expect(store.shiftProject(first?.id ?? '', -1).ok).toBe(false)
      expect(store.shiftProject(last?.id ?? '', 1).ok).toBe(false)
      expect(store.getState().projects.map((project) => project.name)).toEqual(['工程一', '工程二'])
    })

    it('删除工程后剩余工程顺序重排并落盘', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      store.createProject('工程二')
      store.createProject('工程三')
      await store.flush()

      const first = store.getState().projects[0]
      store.deleteProject(first?.id ?? '')
      await store.flush()

      expect(store.getState().projects.map((project) => [project.name, project.order])).toEqual([
        ['工程二', 0],
        ['工程三', 1],
      ])
      expect((await repo.getProject(store.getState().projects[0]?.id ?? ''))?.order).toBe(0)
    })

    it('导入后按导入顺序重建顺序', async () => {
      const store = new LedgerStore(new InMemoryRepo())

      await store.importBundles([
        {
          project: {
            id: 'p2',
            name: '乙工程',
            order: 0,
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
          tracks: [],
          nodes: [],
          todos: [],
          issues: [],
        },
        {
          project: {
            id: 'p1',
            name: '甲工程',
            order: 0,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          tracks: [],
          nodes: [],
          todos: [],
          issues: [],
        },
      ])

      expect(store.getState().projects.map((project) => [project.name, project.order])).toEqual([
        ['乙工程', 0],
        ['甲工程', 1],
      ])
    })
  })

  describe('工程归档', () => {
    it('归档后工程离开活动列表并进入归档列表', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''

      const result = store.archiveProject(projectId)

      expect(result.ok).toBe(true)
      expect(store.getState().projects).toHaveLength(0)
      expect(store.getState().archivedProjects.map((project) => project.name)).toEqual(['工程一'])
    })

    it('归档后记录归档时间', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''

      store.archiveProject(projectId)

      expect(store.getState().archivedProjects[0]?.archivedAt).toBeTruthy()
    })

    it('归档后剩余活动工程的 order 重排为稠密整数', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')
      store.createProject('工程三')
      const projectId = store.getState().projects[1]?.id ?? ''

      store.archiveProject(projectId)

      expect(store.getState().projects.map((project) => [project.name, project.order])).toEqual([
        ['工程一', 0],
        ['工程三', 1],
      ])
    })

    it('归档当前工程后自动选中剩余的第一个工程', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      store.createProject('工程二')
      const firstId = store.getState().projects[0]?.id ?? ''
      store.selectProject(firstId)

      store.archiveProject(firstId)

      expect(store.getState().selectedProjectId).toBe(store.getState().projects[0]?.id)
    })

    it('归档最后一个工程后没有选中项', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''

      store.archiveProject(projectId)

      expect(store.getState().selectedProjectId).toBeNull()
    })

    it('工程不存在时归档失败并返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())

      const result = store.archiveProject('不存在的工程')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('工程不存在')
    })

    it('归档后工程被持久化并带有归档时间', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''

      store.archiveProject(projectId)
      await store.flush()

      expect((await repo.getProject(projectId))?.archivedAt).toBeTruthy()
    })

    it('恢复后工程回到活动列表末尾且归档时间被清除', () => {
      const store = new LedgerStore(new InMemoryRepo())
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''
      store.archiveProject(projectId)
      store.createProject('工程二')

      const result = store.restoreProject(projectId)

      expect(result.ok).toBe(true)
      expect(store.getState().archivedProjects).toHaveLength(0)
      expect(store.getState().projects.map((project) => [project.name, project.order])).toEqual([
        ['工程二', 0],
        ['工程一', 1],
      ])
      expect(store.getState().projects[1]?.archivedAt).toBeUndefined()
    })

    it('恢复后工程被持久化且归档时间被清除', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''
      store.archiveProject(projectId)
      await store.flush()

      store.restoreProject(projectId)
      await store.flush()

      expect((await repo.getProject(projectId))?.archivedAt).toBeUndefined()
    })

    it('恢复不存在的工程时返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())

      const result = store.restoreProject('不存在的工程')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('归档工程不存在')
    })

    it('彻底删除归档工程时连带删除其路线与节点', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''
      const trackId = store.createTrack(projectId, '路线一').ok
        ? store.getState().tracks[0]?.id
        : undefined
      store.createNode(trackId ?? '', '节点一')
      const nodeId = store.getState().nodes[0]?.id ?? ''
      store.archiveProject(projectId)

      const result = store.purgeProject(projectId)
      await store.flush()

      expect(result.ok).toBe(true)
      expect(store.getState().archivedProjects).toHaveLength(0)
      expect(store.getState().tracks).toHaveLength(0)
      expect(store.getState().nodes).toHaveLength(0)
      expect(await repo.getProject(projectId)).toBeUndefined()
      expect(await repo.getTrack(trackId ?? '')).toBeUndefined()
      expect(await repo.getNode(nodeId)).toBeUndefined()
    })

    it('彻底删除不存在的归档工程时返回错误', () => {
      const store = new LedgerStore(new InMemoryRepo())

      const result = store.purgeProject('不存在的工程')

      expect(result.ok).toBe(false)
      expect(result.error).toBe('归档工程不存在')
    })

    it('载入时把已归档工程分到归档列表', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      const projectId = store.getState().projects[0]?.id ?? ''
      store.archiveProject(projectId)
      await store.flush()

      const reloaded = new LedgerStore(repo)
      await reloaded.load()

      expect(reloaded.getState().projects).toHaveLength(0)
      expect(reloaded.getState().archivedProjects.map((project) => project.name)).toEqual(['工程一'])
    })

    it('载入时选中第一个活动工程而不是归档工程', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)
      store.createProject('工程一')
      store.createProject('工程二')
      const firstId = store.getState().projects[0]?.id ?? ''
      store.archiveProject(firstId)
      await store.flush()

      const reloaded = new LedgerStore(repo)
      await reloaded.load()

      expect(reloaded.getState().selectedProjectId).toBe(
        reloaded.getState().projects[0]?.id,
      )
      expect(reloaded.getState().selectedProjectId).not.toBe(firstId)
    })
  })
})
