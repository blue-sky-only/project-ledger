import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_VERSION,
} from '@/data/backup'

/** 构造一份只含一个工程的备份文件 */
function makeBackupFile(): File {
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-11-29T00:00:00.000Z',
    projects: [
      {
        project: {
          id: 'p-import',
          name: '导入工程',
          createdAt: '2026-11-29T00:00:00.000Z',
          updatedAt: '2026-11-29T00:00:00.000Z',
        },
        tracks: [
          {
            id: 't-import',
            projectId: 'p-import',
            name: '导入路线',
            order: 0,
            createdAt: '2026-11-29T00:00:00.000Z',
          },
        ],
        nodes: [
          {
            id: 'n-import',
            trackId: 't-import',
            title: '导入节点',
            status: 'active',
            awaitingConfirm: false,
            order: 0,
            createdAt: '2026-11-29T00:00:00.000Z',
          },
        ],
        todos: [],
        issues: [],
      },
    ],
  }

  return new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' })
}

/** 构造一份只含一个工程的目录文件（project.json） */
function makeProjectFile(): File {
  const projectFile = {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    exportedAt: '2026-11-29T00:00:00.000Z',
    project: {
      id: 'p-project',
      name: '工程文件导入',
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
  }

  return new File([JSON.stringify(projectFile)], 'project.json', {
    type: 'application/json',
  })
}

/** 建好一个旧工程，便于验证导入会整体替换 */
async function setupWithExistingProject(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '旧工程')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  return harness
}

describe('备份导出与导入', () => {
  it('齿轮面板提供导出与导入入口', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '数据与目录设置' }))

    expect(screen.getByRole('menuitem', { name: '导出备份' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导入备份' })).toBeInTheDocument()
    expect(screen.getByLabelText('选择备份文件')).toBeInTheDocument()
  })

  it('导入有效备份后确认并替换数据', async () => {
    const user = userEvent.setup()
    const harness = await setupWithExistingProject(user)

    await user.upload(screen.getByLabelText('选择备份文件'), makeBackupFile())

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    expect(screen.getByText(/将用备份中的 1 个工程、1 条路线、1 个节点/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['导入工程'])
    })
    expect(harness.getState().tracks.map((t) => t.name)).toEqual(['导入路线'])
    expect(screen.queryByRole('button', { name: '旧工程' })).not.toBeInTheDocument()
  })

  it('导入单个工程目录文件后确认并替换数据', async () => {
    const user = userEvent.setup()
    const harness = await setupWithExistingProject(user)

    await user.upload(screen.getByLabelText('选择备份文件'), makeProjectFile())

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    expect(screen.getByText(/将用备份中的 1 个工程、0 条路线、0 个节点/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['工程文件导入'])
    })
    expect(screen.queryByRole('button', { name: '旧工程' })).not.toBeInTheDocument()
  })

  it('取消导入时保留原数据', async () => {
    const user = userEvent.setup()
    const harness = await setupWithExistingProject(user)

    await user.upload(screen.getByLabelText('选择备份文件'), makeBackupFile())
    await screen.findByRole('dialog', { name: '导入备份' })
    await user.click(screen.getByRole('button', { name: '取消' }))

    expect(screen.queryByRole('dialog', { name: '导入备份' })).not.toBeInTheDocument()
    expect(harness.getState().projects.map((p) => p.name)).toEqual(['旧工程'])
  })

  it('导入无效 JSON 时显示错误且不弹出确认', async () => {
    const user = userEvent.setup()
    await setupWithExistingProject(user)

    const file = new File(['{'], 'broken.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('选择备份文件'), file)

    expect(await screen.findByText('文件不是有效的 JSON')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: '导入备份' })).not.toBeInTheDocument()
  })
})
