import { describe, expect, it } from 'vitest'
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

  describe('持久化', () => {
    it('创建的工程被写入仓储', async () => {
      const repo = new InMemoryRepo()
      const store = new LedgerStore(repo)

      store.createProject('滨江厂房改造')
      await store.flush()

      expect(await repo.listProjects()).toHaveLength(1)
    })
  })
})
