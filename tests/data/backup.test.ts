import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_VERSION,
  buildBackup,
  buildProjectFile,
  groupIntoBundles,
  parseBackup,
  parseImportText,
  parseProjectFile,
  serializeBackup,
  serializeProjectFile,
} from '@/data/backup'
import type { Issue, Node, Project, Todo, Track } from '@/domain/types'

function makeProject(id: string, name: string): Project {
  return {
    id,
    name,
    order: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }
}

function makeTrack(id: string, projectId: string, order = 0): Track {
  return { id, projectId, name: `路线${id}`, order, createdAt: '2026-11-29T00:00:00.000Z' }
}

function makeNode(id: string, trackId: string): Node {
  return {
    id,
    trackId,
    title: `节点${id}`,
    status: 'pending',
    awaitingConfirm: false,
    order: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
  }
}

function makeTodo(id: string, nodeId: string): Todo {
  return { id, nodeId, title: `代办${id}`, done: false, createdAt: '2026-11-29T00:00:00.000Z' }
}

function makeIssue(id: string, nodeId: string): Issue {
  return {
    id,
    nodeId,
    title: `问题${id}`,
    status: 'open',
    createdAt: '2026-11-29T00:00:00.000Z',
  }
}

function makeData() {
  return {
    projects: [makeProject('p1', '工程一'), makeProject('p2', '工程二')],
    tracks: [makeTrack('t1', 'p1'), makeTrack('t2', 'p2')],
    nodes: [makeNode('n1', 't1'), makeNode('n2', 't2')],
    todos: [makeTodo('todo1', 'n1'), makeTodo('todo2', 'n2')],
    issues: [makeIssue('i1', 'n1'), makeIssue('i2', 'n2')],
  }
}

describe('备份数据分组', () => {
  it('按工程分组路线、节点、代办与问题', () => {
    const bundles = groupIntoBundles(makeData())

    expect(bundles).toHaveLength(2)
    expect(bundles[0]?.project.name).toBe('工程一')
    expect(bundles[0]?.tracks.map((t) => t.id)).toEqual(['t1'])
    expect(bundles[0]?.nodes.map((n) => n.id)).toEqual(['n1'])
    expect(bundles[0]?.todos.map((t) => t.id)).toEqual(['todo1'])
    expect(bundles[0]?.issues.map((i) => i.id)).toEqual(['i1'])
  })

  it('忽略不属于任何工程的孤立数据', () => {
    const data = makeData()
    data.tracks.push(makeTrack('orphan', 'missing'))
    data.nodes.push(makeNode('orphan-node', 'missing-track'))

    const bundles = groupIntoBundles(data)

    expect(bundles.flatMap((b) => b.tracks.map((t) => t.id))).not.toContain('orphan')
    expect(bundles.flatMap((b) => b.nodes.map((n) => n.id))).not.toContain('orphan-node')
  })
})

describe('备份序列化与解析', () => {
  it('生成的备份包含格式、版本与工程数据', () => {
    const backup = buildBackup(makeData(), '2026-11-29T12:00:00.000Z')

    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.exportedAt).toBe('2026-11-29T12:00:00.000Z')
    expect(backup.projects).toHaveLength(2)
  })

  it('序列化后可以完整解析回来', () => {
    const text = serializeBackup(makeData(), '2026-11-29T12:00:00.000Z')

    expect(parseBackup(text)).toEqual(groupIntoBundles(makeData()))
  })

  it('不是有效 JSON 时给出中文错误', () => {
    expect(() => parseBackup('{')).toThrow('文件不是有效的 JSON')
  })

  it('不是本应用的备份时拒绝', () => {
    expect(() => parseBackup(JSON.stringify({ format: 'other', version: 1, projects: [] }))).toThrow(
      '不是本应用导出的备份文件',
    )
  })

  it('版本不受支持时拒绝', () => {
    expect(() =>
      parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 99, projects: [] })),
    ).toThrow('备份文件版本不受支持')
  })

  it('缺少工程数组时拒绝', () => {
    expect(() =>
      parseBackup(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: '2026-11-29T12:00:00.000Z',
        }),
      ),
    ).toThrow('备份文件缺少工程数据')
  })

  it('缺少明细数组时按空数组处理', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-11-29T12:00:00.000Z',
        projects: [{ project: makeProject('p1', '工程一') }],
      }),
    )

    expect(parsed[0]?.tracks).toEqual([])
    expect(parsed[0]?.nodes).toEqual([])
    expect(parsed[0]?.todos).toEqual([])
    expect(parsed[0]?.issues).toEqual([])
  })

  it('丢弃不属于该工程的明细数据', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-11-29T12:00:00.000Z',
        projects: [
          {
            project: makeProject('p1', '工程一'),
            tracks: [makeTrack('t1', 'p1'), makeTrack('t2', 'p2')],
            nodes: [makeNode('n1', 't1'), makeNode('n2', 't2')],
            todos: [makeTodo('todo1', 'n1'), makeTodo('todo2', 'n2')],
            issues: [makeIssue('i1', 'n1'), makeIssue('i2', 'n2')],
          },
        ],
      }),
    )

    expect(parsed[0]?.tracks.map((t) => t.id)).toEqual(['t1'])
    expect(parsed[0]?.nodes.map((n) => n.id)).toEqual(['n1'])
    expect(parsed[0]?.todos.map((t) => t.id)).toEqual(['todo1'])
    expect(parsed[0]?.issues.map((i) => i.id)).toEqual(['i1'])
  })

  it('工程缺少 id 或名称时拒绝', () => {
    expect(() =>
      parseBackup(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: '2026-11-29T12:00:00.000Z',
          projects: [{ project: { name: '工程一' } }],
        }),
      ),
    ).toThrow('备份文件中的工程数据不完整')
  })

  it('旧备份缺少 order 字段时补默认值', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-11-29T12:00:00.000Z',
        projects: [
          {
            project: {
              id: 'p1',
              name: '工程一',
              createdAt: '2026-11-29T00:00:00.000Z',
              updatedAt: '2026-11-29T00:00:00.000Z',
            },
          },
        ],
      }),
    )

    expect(parsed[0]?.project.order).toBe(0)
  })

  it('备份中的 order 字段原样保留', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-11-29T12:00:00.000Z',
        projects: [{ project: { ...makeProject('p1', '工程一'), order: 3 } }],
      }),
    )

    expect(parsed[0]?.project.order).toBe(3)
  })

  it('归档工程出现在导出的备份中', () => {
    const data = {
      ...makeData(),
      archivedProjects: [{ ...makeProject('p3', '工程三'), archivedAt: '2026-12-02T00:00:00.000Z' }],
    }

    const bundles = groupIntoBundles(data)

    expect(bundles.map((bundle) => bundle.project.name)).toContain('工程三')
  })

  it('归档工程的归档时间在备份往返后保持不变', () => {
    const data = {
      ...makeData(),
      archivedProjects: [{ ...makeProject('p3', '工程三'), archivedAt: '2026-12-02T00:00:00.000Z' }],
    }

    const parsed = parseBackup(serializeBackup(data, '2026-11-29T12:00:00.000Z'))

    const archived = parsed.find((bundle) => bundle.project.id === 'p3')
    expect(archived?.project.archivedAt).toBe('2026-12-02T00:00:00.000Z')
  })

  it('旧备份缺少 archivedAt 字段时视为未归档', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-11-29T12:00:00.000Z',
        projects: [{ project: { ...makeProject('p1', '工程一') } }],
      }),
    )

    expect(parsed[0]?.project.archivedAt).toBeUndefined()
  })
})

describe('单工程目录文件', () => {
  const bundle = groupIntoBundles(makeData())[0]!

  it('生成的文件包含工程格式与版本', () => {
    const file = buildProjectFile(bundle, '2026-11-29T12:00:00.000Z')

    expect(file.format).toBe(PROJECT_FILE_FORMAT)
    expect(file.version).toBe(PROJECT_FILE_VERSION)
    expect(file.project.id).toBe('p1')
    expect(file.tracks).toHaveLength(1)
  })

  it('序列化后可以完整解析回来', () => {
    const text = serializeProjectFile(bundle, '2026-11-29T12:00:00.000Z')

    expect(parseProjectFile(text)).toEqual(bundle)
  })

  it('格式错误时拒绝', () => {
    expect(() =>
      parseProjectFile(JSON.stringify({ format: BACKUP_FORMAT, version: 1, project: bundle.project })),
    ).toThrow('不是本应用的工程目录文件')
  })

  it('版本错误时拒绝', () => {
    expect(() =>
      parseProjectFile(
        JSON.stringify({
          format: PROJECT_FILE_FORMAT,
          version: 99,
          project: bundle.project,
        }),
      ),
    ).toThrow('工程目录文件版本不受支持')
  })

  it('工程数据不完整时拒绝', () => {
    expect(() =>
      parseProjectFile(JSON.stringify({ format: PROJECT_FILE_FORMAT, version: 1, project: {} })),
    ).toThrow('工程目录文件中的工程数据不完整')
  })
})

describe('导入文件解析', () => {
  it('导入全量备份时返回全部工程', () => {
    const text = serializeBackup(makeData(), '2026-11-29T12:00:00.000Z')

    expect(parseImportText(text)).toEqual(groupIntoBundles(makeData()))
  })

  it('导入单个工程 JSON 时返回该工程', () => {
    const bundle = groupIntoBundles(makeData())[0]!
    const text = serializeProjectFile(bundle, '2026-11-29T12:00:00.000Z')

    expect(parseImportText(text)).toEqual([bundle])
  })

  it('不是有效 JSON 时给出中文错误', () => {
    expect(() => parseImportText('{')).toThrow('文件不是有效的 JSON')
  })

  it('不是备份或工程文件时拒绝', () => {
    expect(() => parseImportText(JSON.stringify({ format: 'other', version: 1 }))).toThrow(
      '不是本应用导出的备份或工程文件',
    )
  })

  it('单个工程版本不受支持时拒绝', () => {
    expect(() =>
      parseImportText(
        JSON.stringify({
          format: PROJECT_FILE_FORMAT,
          version: 99,
          project: makeProject('p1', '工程一'),
        }),
      ),
    ).toThrow('工程目录文件版本不受支持')
  })
})

