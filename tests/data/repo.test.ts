import { beforeEach, describe, expect, it } from 'vitest'
import { createLedgerDb } from '@/data/db'
import { LedgerRepo } from '@/data/repo'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

function makeProject(partial: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    name: '滨江厂房改造',
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function makeTrack(partial: Partial<Track> = {}): Track {
  return {
    id: 't1',
    projectId: 'p1',
    name: '土建路线',
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function makeNode(partial: Partial<Node> = {}): Node {
  return {
    id: 'n1',
    trackId: 't1',
    title: '基础验收',
    status: 'pending',
    awaitingConfirm: false,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function makeTodo(partial: Partial<Todo> = {}): Todo {
  return {
    id: 'td1',
    nodeId: 'n1',
    title: '复核测量记录',
    done: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function makeIssue(partial: Partial<Issue> = {}): Issue {
  return {
    id: 'is1',
    nodeId: 'n1',
    title: '临时用电未接驳',
    status: 'open',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

/** 每个用例一套干净的库 */
function createRepo() {
  const db = createLedgerDb(`test-ledger-${Math.random().toString(36).slice(2)}`)
  return new LedgerRepo(db)
}

describe('LedgerRepo', () => {
  let repo: LedgerRepo

  beforeEach(() => {
    repo = createRepo()
  })

  describe('项目', () => {
    it('新增项目后可按 id 读回', async () => {
      await repo.putProject(makeProject())

      expect(await repo.getProject('p1')).toMatchObject({ name: '滨江厂房改造' })
    })

    it('列出全部项目', async () => {
      await repo.putProject(makeProject({ id: 'p1' }))
      await repo.putProject(makeProject({ id: 'p2', name: '设备招标' }))

      const projects = await repo.listProjects()

      expect(projects.map((p) => p.id).sort()).toEqual(['p1', 'p2'])
    })

    it('按 order 升序列出项目', async () => {
      await repo.putProject(makeProject({ id: 'p1', order: 2 }))
      await repo.putProject(makeProject({ id: 'p2', order: 0 }))
      await repo.putProject(makeProject({ id: 'p3', order: 1 }))

      const projects = await repo.listProjects()

      expect(projects.map((p) => p.id)).toEqual(['p2', 'p3', 'p1'])
    })

    it('更新项目名称', async () => {
      await repo.putProject(makeProject())
      await repo.putProject(makeProject({ name: '滨江厂房二期' }))

      expect((await repo.getProject('p1'))?.name).toBe('滨江厂房二期')
    })

    it('删除项目后读回为 undefined', async () => {
      await repo.putProject(makeProject())
      await repo.deleteProject('p1')

      expect(await repo.getProject('p1')).toBeUndefined()
    })
  })

  describe('路线', () => {
    it('新增路线后可按 id 读回', async () => {
      await repo.putTrack(makeTrack())

      expect(await repo.getTrack('t1')).toMatchObject({ name: '土建路线' })
    })

    it('按项目列出路线', async () => {
      await repo.putTrack(makeTrack({ id: 't1' }))
      await repo.putTrack(makeTrack({ id: 't2', projectId: 'p2' }))

      const tracks = await repo.listTracks('p1')

      expect(tracks.map((t) => t.id)).toEqual(['t1'])
    })

    it('删除路线', async () => {
      await repo.putTrack(makeTrack())
      await repo.deleteTrack('t1')

      expect(await repo.getTrack('t1')).toBeUndefined()
    })
  })

  describe('节点', () => {
    it('新增节点后可按 id 读回', async () => {
      await repo.putNode(makeNode())

      expect(await repo.getNode('n1')).toMatchObject({ title: '基础验收' })
    })

    it('按路线列出节点并按 order 升序', async () => {
      await repo.putNode(makeNode({ id: 'n2', order: 2 }))
      await repo.putNode(makeNode({ id: 'n1', order: 0 }))
      await repo.putNode(makeNode({ id: 'n3', order: 1 }))

      const nodes = await repo.listNodes('t1')

      expect(nodes.map((n) => n.id)).toEqual(['n1', 'n3', 'n2'])
    })

    it('删除节点', async () => {
      await repo.putNode(makeNode())
      await repo.deleteNode('n1')

      expect(await repo.getNode('n1')).toBeUndefined()
    })
  })

  describe('代办与问题', () => {
    it('新增代办后按节点列出', async () => {
      await repo.putTodo(makeTodo())
      await repo.putTodo(makeTodo({ id: 'td2', title: '整理验收报告' }))

      const todos = await repo.listTodos('n1')

      expect(todos.map((t) => t.id).sort()).toEqual(['td1', 'td2'])
    })

    it('更新代办勾选状态', async () => {
      await repo.putTodo(makeTodo())
      await repo.putTodo(makeTodo({ done: true }))

      const todos = await repo.listTodos('n1')

      expect(todos[0]?.done).toBe(true)
    })

    it('新增问题后按节点列出', async () => {
      await repo.putIssue(makeIssue())

      const issues = await repo.listIssues('n1')

      expect(issues.map((i) => i.id)).toEqual(['is1'])
    })

    it('更新问题解决状态与解决说明', async () => {
      await repo.putIssue(makeIssue())
      await repo.putIssue(
        makeIssue({ status: 'resolved', resolution: '已由供电所接驳', resolvedAt: '2026-02-01T00:00:00.000Z' }),
      )

      const issues = await repo.listIssues('n1')

      expect(issues[0]?.status).toBe('resolved')
      expect(issues[0]?.resolution).toBe('已由供电所接驳')
    })

    it('删除代办', async () => {
      await repo.putTodo(makeTodo())
      await repo.deleteTodo('td1')

      expect(await repo.listTodos('n1')).toHaveLength(0)
    })

    it('删除问题', async () => {
      await repo.putIssue(makeIssue())
      await repo.deleteIssue('is1')

      expect(await repo.listIssues('n1')).toHaveLength(0)
    })
  })

  describe('级联删除', () => {
    it('删除节点时同时删除其代办与问题', async () => {
      await repo.putNode(makeNode())
      await repo.putTodo(makeTodo())
      await repo.putIssue(makeIssue())

      await repo.deleteNodeCascade('n1')

      expect(await repo.listTodos('n1')).toHaveLength(0)
      expect(await repo.listIssues('n1')).toHaveLength(0)
    })

    it('删除路线时同时删除其节点、代办与问题', async () => {
      await repo.putTrack(makeTrack())
      await repo.putNode(makeNode())
      await repo.putTodo(makeTodo())
      await repo.putIssue(makeIssue())

      await repo.deleteTrackCascade('t1')

      expect(await repo.listNodes('t1')).toHaveLength(0)
      expect(await repo.listTodos('n1')).toHaveLength(0)
      expect(await repo.listIssues('n1')).toHaveLength(0)
    })

    it('删除项目时同时删除其路线、节点、代办与问题', async () => {
      await repo.putProject(makeProject())
      await repo.putTrack(makeTrack())
      await repo.putNode(makeNode())
      await repo.putTodo(makeTodo())
      await repo.putIssue(makeIssue())

      await repo.deleteProjectCascade('p1')

      expect(await repo.listTracks('p1')).toHaveLength(0)
      expect(await repo.listNodes('t1')).toHaveLength(0)
      expect(await repo.listTodos('n1')).toHaveLength(0)
      expect(await repo.listIssues('n1')).toHaveLength(0)
    })
  })

  describe('节点内容整体保存', () => {
    it('保存节点时其代办与问题一并写入', async () => {
      await repo.saveNodeWithContent(
        makeNode({ status: 'active' }),
        [makeTodo({ done: true })],
        [makeIssue({ status: 'resolved' })],
      )

      const node = await repo.getNode('n1')
      const todos = await repo.listTodos('n1')
      const issues = await repo.listIssues('n1')

      expect(node?.status).toBe('active')
      expect(todos[0]?.done).toBe(true)
      expect(issues[0]?.status).toBe('resolved')
    })

    it('保存时移除该节点下已不存在的代办与问题', async () => {
      await repo.saveNodeWithContent(makeNode(), [makeTodo()], [makeIssue()])
      await repo.saveNodeWithContent(makeNode(), [], [])

      expect(await repo.listTodos('n1')).toHaveLength(0)
      expect(await repo.listIssues('n1')).toHaveLength(0)
    })
  })

  describe('持久化', () => {
    it('重新打开数据库后数据仍在', async () => {
      const name = `persist-ledger-${Math.random().toString(36).slice(2)}`
      const first = new LedgerRepo(createLedgerDb(name))
      await first.putProject(makeProject())
      await first.putTrack(makeTrack())
      await first.putNode(makeNode())
      first.db.close()

      const second = new LedgerRepo(createLedgerDb(name))
      const project = await second.getProject('p1')
      const nodes = await second.listNodes('t1')
      second.db.close()

      expect(project?.name).toBe('滨江厂房改造')
      expect(nodes.map((n) => n.id)).toEqual(['n1'])
    })
  })

  describe('整体替换', () => {
    it('用备份数据替换现有全部内容', async () => {
      await repo.putProject(makeProject())
      await repo.putTrack(makeTrack())
      await repo.putNode(makeNode())
      await repo.putTodo(makeTodo())
      await repo.putIssue(makeIssue())

      await repo.replaceAll([
        {
          project: makeProject({ id: 'p2', name: '新工程' }),
          tracks: [makeTrack({ id: 't2', projectId: 'p2', name: '设备路线' })],
          nodes: [makeNode({ id: 'n2', trackId: 't2', title: '设备进场' })],
          todos: [makeTodo({ id: 'td2', nodeId: 'n2', title: '核对清单' })],
          issues: [makeIssue({ id: 'is2', nodeId: 'n2', title: '场地未移交' })],
        },
      ])

      expect((await repo.listProjects()).map((p) => p.id)).toEqual(['p2'])
      expect((await repo.listTracks('p2')).map((t) => t.id)).toEqual(['t2'])
      expect((await repo.listNodes('t2')).map((n) => n.id)).toEqual(['n2'])
      expect((await repo.listTodos('n2')).map((t) => t.id)).toEqual(['td2'])
      expect((await repo.listIssues('n2')).map((i) => i.id)).toEqual(['is2'])
      expect(await repo.listTracks('p1')).toEqual([])
      expect(await repo.listNodes('t1')).toEqual([])
    })

    it('空备份清空全部数据', async () => {
      await repo.putProject(makeProject())
      await repo.putTrack(makeTrack())
      await repo.putNode(makeNode())

      await repo.replaceAll([])

      expect(await repo.listProjects()).toEqual([])
      expect(await repo.listTracks('p1')).toEqual([])
      expect(await repo.listNodes('t1')).toEqual([])
    })
  })

  describe('事务原子性', () => {
    it('保存过程中出错时不留下部分写入', async () => {
      const db = createLedgerDb(`atomic-ledger-${Math.random().toString(36).slice(2)}`)
      const repo = new LedgerRepo(db)
      await repo.putNode(makeNode())

      // 主键为 undefined 会让写入抛出 DataError，用于制造事务中途失败。
      const brokenTodo = makeTodo({ id: undefined as unknown as string })

      await expect(
        repo.saveNodeWithContent(makeNode({ title: '新标题' }), [brokenTodo], []),
      ).rejects.toBeTruthy()

      const node = await repo.getNode('n1')
      const todos = await repo.listTodos('n1')
      db.close()

      // 节点标题与代办都应保持写入前的状态。
      expect(node?.title).toBe('基础验收')
      expect(todos).toHaveLength(0)
    })

    it('级联删除中途出错时不留下部分删除', async () => {
      const db = createLedgerDb(`atomic-cascade-${Math.random().toString(36).slice(2)}`)
      const repo = new LedgerRepo(db)
      await repo.putProject(makeProject())
      await repo.putTrack(makeTrack())
      await repo.putNode(makeNode())
      await repo.putTodo(makeTodo())

      const original = db.tracks.delete.bind(db.tracks)
      db.tracks.delete = (async (): Promise<never> => {
        throw new Error('模拟删除路线失败')
      }) as unknown as typeof db.tracks.delete

      await expect(repo.deleteTrackCascade('t1')).rejects.toThrow('模拟删除路线失败')
      db.tracks.delete = original

      const nodes = await repo.listNodes('t1')
      const todos = await repo.listTodos('n1')
      db.close()

      // 节点与代办都应仍在。
      expect(nodes.map((n) => n.id)).toEqual(['n1'])
      expect(todos.map((t) => t.id)).toEqual(['td1'])
    })
  })
})
