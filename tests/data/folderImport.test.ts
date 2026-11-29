import { describe, expect, it } from 'vitest'
import { parseProjectFolder } from '@/data/folderImport'
import {
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_VERSION,
} from '@/data/backup'

function projectJson(id: string, name: string): string {
  return JSON.stringify({
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    exportedAt: '2026-11-29T00:00:00.000Z',
    project: {
      id,
      name,
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
  })
}

function fakeFile(path: string, content: string) {
  return {
    name: path.split('/').pop() ?? path,
    webkitRelativePath: path,
    text: async () => content,
  }
}

describe('项目文件夹导入', () => {
  it('解析根目录下的工程子目录', async () => {
    const result = await parseProjectFolder([
      fakeFile('项目根目录/工程一/project.json', projectJson('p1', '工程一')),
      fakeFile('项目根目录/工程二/project.json', projectJson('p2', '工程二')),
      fakeFile('项目根目录/工程一/说明.txt', '忽略'),
    ])

    expect(result.bundles.map((b) => b.project.id)).toEqual(['p1', 'p2'])
    expect(result.bundles[0]?.project.directoryName).toBe('工程一')
    expect(result.errors).toEqual([])
  })

  it('解析直接选择的单个工程目录', async () => {
    const result = await parseProjectFolder([
      fakeFile('工程一/project.json', projectJson('p1', '工程一')),
    ])

    expect(result.bundles).toHaveLength(1)
    expect(result.bundles[0]?.project.directoryName).toBe('工程一')
  })

  it('忽略非工程文件与过深路径', async () => {
    const result = await parseProjectFolder([
      fakeFile('项目根目录/工程一/子目录/project.json', projectJson('p1', '工程一')),
      fakeFile('项目根目录/其他.txt', '忽略'),
    ])

    expect(result.bundles).toEqual([])
  })

  it('损坏的工程文件被记录且不影响其他工程', async () => {
    const result = await parseProjectFolder([
      fakeFile('项目根目录/工程一/project.json', projectJson('p1', '工程一')),
      fakeFile('项目根目录/损坏/project.json', '{'),
    ])

    expect(result.bundles.map((b) => b.project.id)).toEqual(['p1'])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('损坏')
  })
})
