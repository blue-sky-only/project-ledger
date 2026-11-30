import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createLedgerDb } from '@/data/db'
import { saveThemePreference } from '@/data/settings'
import type { DirectoryPort } from '@/data/directoryPort'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'

/** 构造目录能力桩 */
function makePort(overrides: Partial<DirectoryPort> = {}): DirectoryPort {
  const root = new FakeDirectoryHandle('项目根目录')
  return {
    supported: () => true,
    pickRoot: async () => root,
    loadRoot: async () => null,
    saveRoot: async () => {},
    scan: async () => ({ bundles: [], errors: [] }),
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    ...overrides,
  }
}

/** 打开齿轮面板 */
async function openGearPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '设置' }))
}

/** 读取当前生效的主题标识 */
function currentTheme(): string | null {
  return document.documentElement.getAttribute('data-theme')
}

describe('外观分区', () => {
  it('齿轮面板内提供外观分区与全部主题选项', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.getByRole('group', { name: '外观' })).toBeInTheDocument()
    for (const name of ['跟随系统', '宣纸', '竹青', '青灰', '朱印', '藕荷', '夜墨']) {
      expect(screen.getByRole('menuitemradio', { name: new RegExp(name) })).toBeInTheDocument()
    }
  })

  it('选择某套主题后立即生效到根元素', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitemradio', { name: /竹青/ }))

    expect(currentTheme()).toBe('zhuqing')
  })

  it('选中项标记为已选中', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitemradio', { name: /夜墨/ }))

    expect(screen.getByRole('menuitemradio', { name: /夜墨/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('menuitemradio', { name: /宣纸/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('跟随系统时按系统外观解析主题', async () => {
    const user = userEvent.setup()
    const matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })
    vi.stubGlobal('matchMedia', matchMedia)

    render(<App harness={createTestHarness()} directory={makePort()} />)
    await openGearPanel(user)
    await user.click(screen.getByRole('menuitemradio', { name: /跟随系统/ }))

    await waitFor(() => expect(currentTheme()).toBe('yemo'))
    vi.unstubAllGlobals()
  })

  it('选择的主题在重新打开面板后仍标记为已选中', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitemradio', { name: /朱印/ }))
    // 面板保持展开便于实时预览，关闭后再次打开应仍标记为已选中
    await openGearPanel(user)
    await openGearPanel(user)

    expect(screen.getByRole('menuitemradio', { name: /朱印/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('外观分区不打断原有的数据与目录操作', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.getByText('项目目录：未设置')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导出备份' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导入备份' })).toBeInTheDocument()
  })

  it('切换主题时同步写入本地存储，刷新前即可还原', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitemradio', { name: /夜墨/ }))

    // 偏好必须同步落盘，否则刷新会丢失刚切换的主题
    expect(localStorage.getItem('ledger-theme-preference')).toBe('yemo')
    expect(localStorage.getItem('ledger-theme')).toBe('yemo')
  })

  it('本地存储中的偏好优先于设置表中的旧值', async () => {
    // 设置表里残留着旧主题，本地存储里是刚切换的新主题
    const database = createLedgerDb(`theme-${Math.random().toString(36).slice(2)}`)
    await saveThemePreference('yemo', database)

    localStorage.setItem('ledger-theme-preference', 'zhuyin')
    localStorage.setItem('ledger-theme', 'zhuyin')

    render(<App harness={createTestHarness()} directory={makePort()} />)

    await waitFor(() => expect(currentTheme()).toBe('zhuyin'))
    database.close()
  })
})
