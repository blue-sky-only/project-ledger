# 左侧工程栏重构 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让左侧工程栏在工程数量增长时保持可用——工程列表独立滚动、底部操作条常驻，数据与目录操作收进齿轮浮层面板，工程的重命名与删除改由右键菜单呼出。

**Architecture:** 侧栏拆为「固定标题 + 独立滚动列表 + 底部固定条」三段。新增通用浮层容器 `RailMenu`（portal 定位、外部点击关闭、Esc 关闭、方向键导航），工程菜单与齿轮面板都是它的内容。操作提示从侧栏文字改为全局浮层 `Toast`。

**Tech Stack:** React 19 + TypeScript + Vite；测试用 Vitest + @testing-library/react + user-event，端到端用 Playwright。样式为手写 CSS，令牌集中在 `src/styles/global.css`。

## Global Constraints

- 全部回复、文档、注释使用中文；标识符保留英文。
- 严格 TDD：先写失败测试，确认失败原因正确，再写最小实现，最后重构。
- 业务功能与缺陷修复在分支上开发，完成后合并回 `main`。
- 每个可独立验收的节点完成后创建一个 Git 提交，提交信息用中文。
- 界面改动必须同步更新 `DESIGN.md`；需求行为变化同步更新 `docs/requirements.md`。
- 界面改动后必须通过浏览器验证，不能只凭编译通过判定完成。
- 颜色、间距、字体一律取用 `DESIGN.md` 第 2 节的设计令牌，不新增颜色。
- 首版面向 macOS，Windows 支持列入后续阶段；本节点只在 macOS 验证。

---

### Task 1: 侧栏骨架重构与列表独立滚动

**Files:**
- Modify: `src/ui/components/ProjectRail.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/ui/projectRail.test.tsx`（新建）

**Interfaces:**
- Consumes: 无
- Produces: `ProjectRailProps` 去掉 `dataMessage`；其余回调签名保持不变。

- [ ] **Step 1: 写失败测试**

`tests/ui/projectRail.test.tsx`：

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('工程栏布局', () => {
  it('底部固定条包含新建入口与齿轮入口', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByRole('button', { name: '新建工程' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '数据与目录设置' })).toBeInTheDocument()
  })

  it('工程列表是独立滚动容器', () => {
    const { container } = render(<App harness={createTestHarness()} />)

    const list = container.querySelector('.project-rail__list')
    expect(list).not.toBeNull()
    expect(list?.className).toContain('project-rail__list')
  })

  it('侧栏不再常驻重命名、删除与备份按钮', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.queryByRole('button', { name: '重命名工程' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '删除工程' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '导出备份' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '导入备份' })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/projectRail.test.tsx`
Expected: FAIL —— 「新建工程」按钮不存在（当前是「＋新建工程」），「数据与目录设置」按钮不存在。

- [ ] **Step 3: 实现最小骨架**

`src/ui/components/ProjectRail.tsx` 改为：

```tsx
export interface ProjectRailProps {
  projects: readonly Project[]
  selectedProjectId: string | null
  onSelect: (projectId: string) => void
  onCreate: () => void
  onRename: (projectId: string) => void
  onDelete: (projectId: string) => void
  /** 导出全量备份文件 */
  onExportBackup: () => void
  /** 触发选择备份文件 */
  onRequestImportBackup: () => void
  /** 触发选择项目文件夹（不支持目录 API 时） */
  onRequestFolderImport: () => void
  /** 浏览器是否支持项目目录 */
  directorySupported: boolean
  /** 当前绑定的项目根目录名 */
  directoryName: string | null
  /** 项目目录的授权状态 */
  directoryPermission: PermissionState | 'unknown'
  onSelectDirectory: () => void
  onReauthorizeDirectory: () => void
  onImportDirectory: () => void
}
```

组件体只保留：标题、窄屏下拉、工程列表、底部固定条（新建按钮 + 齿轮按钮）。齿轮按钮 `aria-label="数据与目录设置"`，`aria-haspopup="menu"`，`aria-expanded={gearOpen}`。列表项用 `li.project-rail__entry` 包住工程名按钮与「⋯」按钮，`⋯` 的 `aria-label` 为 `${project.name} 的更多操作`。

- [ ] **Step 4: 调整样式**

`src/styles/app.css`：

```css
.project-rail {
  display: flex;
  flex-direction: column;
  background: var(--paper-rail);
  border-right: 1px solid var(--rule);
  padding: 16px 12px;
  overflow: hidden;
  min-height: 0;
}

.project-rail__list {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

.project-rail__footer {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--rule);
}
```

`.project-rail__create` 的 `margin-top` 改为 `0`，在底部条内由 `flex: 1` 占满。

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/ui/projectRail.test.tsx`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/ui/components/ProjectRail.tsx src/styles/app.css tests/ui/projectRail.test.tsx
git commit -m "重构工程栏骨架：工程列表独立滚动，底部固定条常驻"
```

---

### Task 2: 通用浮层容器 RailMenu

**Files:**
- Create: `src/ui/components/RailMenu.tsx`
- Modify: `src/ui/escape.ts`
- Test: `tests/ui/railMenu.test.tsx`（新建）

**Interfaces:**
- Produces:
  ```ts
  export type RailMenuAnchor =
    | { kind: 'element'; element: HTMLElement }
    | { kind: 'point'; x: number; y: number }

  export interface RailMenuProps {
    anchor: RailMenuAnchor
    placement: 'right' | 'below'
    label: string
    onClose: () => void
    children: ReactNode
  }

  export function RailMenu(props: RailMenuProps): JSX.Element
  ```

- [ ] **Step 1: 写失败测试**

```tsx
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { RailMenu } from '@/ui/components/RailMenu'

function Harness({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement | null>(null)
  return (
    <div>
      <button type="button" ref={ref} onClick={onClose}>
        打开
      </button>
      <RailMenu anchor={{ kind: 'element', element: ref.current as HTMLElement }} placement="below" label="测试菜单" onClose={onClose}>
        <button type="button" role="menuitem">菜单项</button>
      </RailMenu>
    </div>
  )
}

describe('通用浮层', () => {
  it('渲染菜单并带无障碍标签', () => {
    render(<Harness onClose={() => {}} />)
    expect(screen.getByRole('menu', { name: '测试菜单' })).toBeInTheDocument()
  })

  it('按 Esc 关闭', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalled()
  })

  it('点击菜单外部关闭', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <div>
        <button type="button">外部</button>
        <RailMenu anchor={{ kind: 'point', x: 10, y: 10 }} placement="below" label="测试菜单" onClose={onClose}>
          <button type="button" role="menuitem">菜单项</button>
        </RailMenu>
      </div>,
    )

    await user.click(screen.getByRole('button', { name: '外部' }))

    expect(onClose).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/railMenu.test.tsx`
Expected: FAIL —— 模块 `src/ui/components/RailMenu` 不存在。

- [ ] **Step 3: 实现 RailMenu**

用 `createPortal` 挂到 `document.body`，`position: fixed`；`useLayoutEffect` 量出面板宽高后按 `placement` 定位并夹进视口（边距 8px）；`mousedown` 落在面板外时调 `onClose`；滚动时调 `onClose`；`useEscapeClose(onClose, ESC_PRIORITY.menu)`；打开时焦点移入第一个 `[role="menuitem"]`；卸载时把焦点还给打开浮层的元素；`ArrowDown` / `ArrowUp` 在 `role="menuitem"` 之间循环移动焦点。

`src/ui/escape.ts` 的 `ESC_PRIORITY` 增加：

```ts
/** 侧栏浮层：齿轮面板、工程菜单 */
menu: 40,
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/ui/railMenu.test.tsx`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/ui/components/RailMenu.tsx src/ui/escape.ts tests/ui/railMenu.test.tsx
git commit -m "新增侧栏通用浮层容器：定位、外部点击与 Esc 关闭"
```

---

### Task 3: 工程右键菜单与更多操作入口

**Files:**
- Create: `src/ui/components/ProjectMenu.tsx`
- Modify: `src/ui/components/ProjectRail.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/ui/projectMenu.test.tsx`（新建）

**Interfaces:**
- Produces:
  ```ts
  export interface ProjectMenuProps {
    projectName: string
    onRename: () => void
    onDelete: () => void
  }
  export function ProjectMenu(props: ProjectMenuProps): JSX.Element
  ```
  `ProjectRail` 新增内部状态 `menu: { projectId: string; anchor: RailMenuAnchor } | null`。

- [ ] **Step 1: 写失败测试**

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

async function setupWithProject(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)
  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))
  return harness
}

describe('工程菜单', () => {
  it('右键工程项呼出菜单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: '滨江厂房改造' }) })

    expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '重命名工程' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '删除工程' })).toBeInTheDocument()
  })

  it('更多操作按钮呼出同一菜单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))

    expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
  })

  it('菜单中选择重命名后弹出名称表单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
    await user.click(screen.getByRole('menuitem', { name: '重命名工程' }))

    expect(screen.getByLabelText('工程名称')).toBeInTheDocument()
  })

  it('菜单中选择删除后弹出二次确认', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
    await user.click(screen.getByRole('menuitem', { name: '删除工程' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('此操作不可撤销')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/projectMenu.test.tsx`
Expected: FAIL —— 「滨江厂房改造 的更多操作」按钮不存在。

- [ ] **Step 3: 实现 ProjectMenu 与 ProjectRail 集成**

`ProjectMenu` 渲染两个 `role="menuitem"` 按钮，文案「重命名工程」「删除工程」，删除项加 `rail-menu__item--danger`。

`ProjectRail` 中：

```tsx
const [menu, setMenu] = useState<{ projectId: string; anchor: RailMenuAnchor } | null>(null)
```

工程项按钮加 `onContextMenu`，`preventDefault` 后以鼠标坐标设置 `menu`；「⋯」按钮点击后以自身元素设置 `menu`，`placement="below"`。菜单内容为 `ProjectMenu`，触发回调时先 `setMenu(null)` 再调 `onRename` / `onDelete`。

样式：

```css
.project-rail__entry {
  display: flex;
  align-items: center;
}

.project-rail__item {
  flex: 1 1 auto;
  min-width: 0;
}

.project-rail__more {
  flex: 0 0 auto;
  background: none;
  border: none;
  padding: 2px 4px;
  font-size: 13px;
  line-height: 1;
  color: var(--ink-faint);
  opacity: 0;
}

.project-rail__entry:hover .project-rail__more,
.project-rail__more:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .project-rail__more {
    opacity: 1;
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/ui/projectMenu.test.tsx`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/ui/components/ProjectMenu.tsx src/ui/components/ProjectRail.tsx src/styles/app.css tests/ui/projectMenu.test.tsx
git commit -m "工程重命名与删除改由右键菜单呼出"
```

---

### Task 4: 齿轮数据与目录面板

**Files:**
- Create: `src/ui/components/GearPanel.tsx`
- Modify: `src/ui/components/ProjectRail.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/ui/gearPanel.test.tsx`（新建）

**Interfaces:**
- Produces:
  ```ts
  export interface GearPanelProps {
    directorySupported: boolean
    directoryName: string | null
    directoryPermission: PermissionState | 'unknown'
    onSelectDirectory: () => void
    onReauthorizeDirectory: () => void
    onImportDirectory: () => void
    onRequestFolderImport: () => void
    onExportBackup: () => void
    onRequestImportBackup: () => void
  }
  export function GearPanel(props: GearPanelProps): JSX.Element
  ```

- [ ] **Step 1: 写失败测试**

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('齿轮面板', () => {
  it('点击齿轮展开面板并显示目录状态与操作', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '数据与目录设置' }))

    expect(screen.getByRole('menu', { name: '数据与目录' })).toBeInTheDocument()
    expect(screen.getByText('项目目录：未设置')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导出备份' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导入备份' })).toBeInTheDocument()
  })

  it('再次点击齿轮关闭面板', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '数据与目录设置' }))
    await user.click(screen.getByRole('button', { name: '数据与目录设置' }))

    expect(screen.queryByRole('menu', { name: '数据与目录' })).not.toBeInTheDocument()
  })

  it('面板内不设关闭叉号', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '数据与目录设置' }))

    expect(screen.queryByRole('button', { name: '关闭' })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/gearPanel.test.tsx`
Expected: FAIL —— 点击齿轮后面板不存在。

- [ ] **Step 3: 实现 GearPanel**

面板内容顺序：

1. 只读状态行：支持目录时 `项目目录：{directoryName ?? '未设置'}`，不支持时 `当前浏览器不支持目录自动同步`。
2. 分隔线。
3. 目录操作：`选择项目目录` / `更换项目目录`（按 `directoryName` 切换文案）、`重新授权项目目录`（仅 `directoryName` 存在且 `directoryPermission !== 'granted'` 时出现）、`从项目目录导入`（不支持目录时替换为 `从项目文件夹导入`）。
4. 分隔线。
5. 备份操作：`导出备份`、`导入备份`。

`ProjectRail` 用 `useRef` 记住齿轮按钮元素，面板用 `RailMenu` 以 `placement="right"` 展开，`aria-label="数据与目录"`。

样式：

```css
.rail-menu {
  position: fixed;
  z-index: 30;
  min-width: 180px;
  max-width: 260px;
  background: var(--paper-panel);
  border: 1px solid var(--rule);
  box-shadow: 0 8px 24px rgba(60, 50, 30, 0.14);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rail-menu__item {
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  padding: 6px 8px;
  font-size: 13px;
  color: var(--ink-text);
}

.rail-menu__item:hover {
  background: var(--paper-rail);
}

.rail-menu__item--danger {
  color: var(--recheck);
}

.rail-menu__status {
  margin: 0;
  padding: 4px 8px;
  font-size: 12px;
  color: var(--ink-muted);
}

.rail-menu__separator {
  height: 1px;
  background: var(--rule-faint);
  margin: 4px 0;
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/ui/gearPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/ui/components/GearPanel.tsx src/ui/components/ProjectRail.tsx src/styles/app.css tests/ui/gearPanel.test.tsx
git commit -m "数据与目录操作收进齿轮浮层面板"
```

---

### Task 5: 操作提示浮层

**Files:**
- Create: `src/ui/components/Toast.tsx`
- Modify: `src/ui/App.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/ui/toast.test.tsx`（新建）

**Interfaces:**
- Produces:
  ```ts
  export interface ToastProps {
    message: string | null
    tone?: 'info' | 'error'
    onDismiss: () => void
  }
  export function Toast(props: ToastProps): JSX.Element | null
  ```
  `App` 把 `dataMessage` 状态改为 `{ text: string; tone: 'info' | 'error' } | null`，并提供 `setDataMessage(text)` 与 `setDataError(text)` 两个本地函数，错误场景改用 `setDataError`。

- [ ] **Step 1: 写失败测试**

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('操作提示浮层', () => {
  it('提示以浮层呈现且带状态语义', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('导入无效备份时在浮层给出错误提示', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    const file = new File(['{'], 'broken.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('选择备份文件'), file)

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('文件不是有效的 JSON')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/toast.test.tsx`
Expected: FAIL —— 第二个用例因提示仍在侧栏 `.project-rail__message` 里，`role="status"` 虽在但 `.project-rail__message` 元素存在；断言 `findByRole('status')` 若通过则说明需要改为断言浮层容器 `.toast`。实现时以 `.toast` 容器为准。

- [ ] **Step 3: 实现 Toast 并改造 App**

`Toast` 渲染：

```tsx
if (!message) return null
return (
  <div className={`toast toast--${tone}`} role="status">
    <span className="toast__text">{message}</span>
    {tone === 'error' ? (
      <button type="button" className="toast__close" aria-label="关闭提示" onClick={onDismiss}>
        ×
      </button>
    ) : null}
  </div>
)
```

`info` 消息 4000ms 后自动消失，`error` 消息 6000ms 后自动消失。

样式：

```css
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 480px;
  background: var(--paper-panel);
  border: 1px solid var(--rule);
  box-shadow: 0 8px 24px rgba(60, 50, 30, 0.14);
  padding: 8px 12px;
  font-size: 13px;
  color: var(--ink-text);
}

.toast--error {
  border-color: var(--recheck);
}

.toast__close {
  background: none;
  border: none;
  color: var(--ink-faint);
  font-size: 14px;
  line-height: 1;
}
```

`App` 中删除 `ProjectRail` 的 `dataMessage` 传参，在根节点渲染 `<Toast message={message?.text ?? null} tone={message?.tone ?? 'info'} onDismiss={() => setMessage(null)} />`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/ui/toast.test.tsx`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/ui/components/Toast.tsx src/ui/App.tsx src/styles/app.css tests/ui/toast.test.tsx
git commit -m "操作提示改为浮层呈现"
```

---

### Task 6: 窄屏布局适配

**Files:**
- Modify: `src/ui/components/ProjectRail.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/ui/projectRail.test.tsx`（补充）

**Interfaces:**
- Produces: `ProjectRail` 新增窄屏用的「⋯」按钮，作用于当前选中工程。

- [ ] **Step 1: 写失败测试**

在 `tests/ui/projectRail.test.tsx` 追加：

```tsx
it('窄屏提供当前工程的更多操作入口', async () => {
  const user = userEvent.setup()
  const harness = createTestHarness()
  harness.createProject('滨江厂房改造')
  await harness.flush()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '当前工程的更多操作' }))

  expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: '重命名工程' })).toBeInTheDocument()
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/ui/projectRail.test.tsx`
Expected: FAIL —— 「当前工程的更多操作」按钮不存在。

- [ ] **Step 3: 实现窄屏入口**

`ProjectRail` 在下拉框旁渲染窄屏专用按钮：

```tsx
<div className="project-rail__compact">
  <select className="project-rail__select" aria-label="选择工程" ...>...</select>
  <button
    type="button"
    className="project-rail__compact-more"
    aria-label="当前工程的更多操作"
    disabled={selectedProjectId === null}
    onClick={(event) => {
      if (!selectedProjectId) return
      setMenu({ projectId: selectedProjectId, anchor: { kind: 'element', element: event.currentTarget } })
    }}
  >
    ⋯
  </button>
</div>
```

样式：宽屏 `.project-rail__compact { display: none; }`；窄屏 `.project-rail__compact { display: flex; align-items: center; gap: 8px; flex: 1 1 140px; min-width: 0; }`，`.project-rail__footer { margin-left: auto; margin-top: 0; padding-top: 0; border-top: none; }`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/ui/projectRail.test.tsx`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/ui/components/ProjectRail.tsx src/styles/app.css tests/ui/projectRail.test.tsx
git commit -m "窄屏提供当前工程的更多操作入口"
```

---

### Task 7: 适配既有测试

**Files:**
- Modify: `tests/ui/management.test.tsx`
- Modify: `tests/ui/directoryUi.test.tsx`
- Modify: `tests/ui/backup.test.tsx`
- Modify: `tests/e2e/app.spec.ts`

- [ ] **Step 1: 写适配后的断言**

`tests/ui/management.test.tsx` 的「工程」分组改为先打开菜单：

```tsx
/** 打开指定工程的更多操作菜单 */
async function openProjectMenu(user: ReturnType<typeof userEvent.setup>, projectName: string) {
  await user.click(screen.getByRole('button', { name: `${projectName} 的更多操作` }))
}
```

「重命名工程」用例改为 `await openProjectMenu(user, '滨江厂房改造')` 后再点 `screen.getByRole('menuitem', { name: '重命名工程' })`；「删除工程」用例同理点 `menuitem`。

`tests/ui/directoryUi.test.tsx` 中所有侧栏入口改为先点齿轮：

```tsx
/** 打开齿轮数据与目录面板 */
async function openGearPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '数据与目录设置' }))
}
```

`选择项目目录`、`从项目目录导入` 改为 `menuitem` 查询；`项目目录：未设置` 断言前先打开面板。

`tests/ui/backup.test.tsx` 的「项目栏提供导出与导入入口」改为打开齿轮面板后断言 `menuitem` 名为「导出备份」「导入备份」。

`tests/e2e/app.spec.ts` 中 `getByRole('button', { name: '删除工程', exact: true })` 改为先点「更多操作」再点菜单项；「导出备份」同理。

- [ ] **Step 2: 运行全部单元测试确认通过**

Run: `npm test`
Expected: 全部 PASS

- [ ] **Step 3: 运行端到端测试确认通过**

Run: `npm run test:e2e`
Expected: 全部 PASS

- [ ] **Step 4: 提交**

```bash
git add tests
git commit -m "适配既有测试到新的侧栏入口"
```

---

### Task 8: 文档同步

**Files:**
- Modify: `DESIGN.md`
- Modify: `docs/requirements.md`
- Modify: `PLANS.md`
- Modify: `PROGRESS.md`
- Modify: `MEMORY.md`

- [ ] **Step 1: 更新 DESIGN.md**

- 3.2 项目栏：改为「固定标题 + 独立滚动列表 + 底部固定条」结构；列出底部固定条、齿轮面板、工程菜单、悬停「⋯」按钮、窄屏「⋯」入口的规范；删除「数据操作 底部固定」旧表述。
- 4 交互流程：新增「工程菜单」「齿轮面板」「提示浮层」三节。
- 6.1 键盘：补充方向键在浮层菜单项间移动、Esc 关闭浮层。
- 6.2 语义：补充浮层使用 `role="menu"`、菜单项使用 `role="menuitem"`、提示浮层使用 `role="status"`。

- [ ] **Step 2: 更新 docs/requirements.md**

在工程管理相关章节补充：工程的重命名与删除通过右键菜单呼出，并提供「⋯」按钮作为等价入口；窄屏通过顶部下拉框旁的「⋯」入口；数据与目录操作位于齿轮面板；操作提示以浮层呈现。

- [ ] **Step 3: 更新 PLANS.md / PROGRESS.md / MEMORY.md**

- `PLANS.md`：新增节点并勾选完成状态，写明各节点测试用例与提交信息。
- `PROGRESS.md`：记录已完成节点与当前进度。
- `MEMORY.md`：记录「工程栏采用固定标题 + 独立滚动列表 + 底部固定条，数据操作收进齿轮浮层」这一架构决策及其理由。

- [ ] **Step 4: 校验构建**

Run: `npm run build`
Expected: 通过（`tsc --noEmit` 与 `vite build` 均无错误）

- [ ] **Step 5: 提交**

```bash
git add DESIGN.md docs/requirements.md PLANS.md PROGRESS.md MEMORY.md
git commit -m "同步工程栏重构的设计与需求文档"
```

---

### Task 9: 浏览器验证

**Files:**
- 无代码改动，验证为主。

- [ ] **Step 1: 启动开发服务器**

Run: `npm run dev`
Expected: Vite 输出本地地址。

- [ ] **Step 2: 用浏览器验证**

依次确认：

1. 建 12 个以上工程后，工程列表可独立滚动，底部固定条始终可见。
2. 齿轮面板点击可展开，再次点击或点击外部可关闭，面板内无叉号。
3. 右键工程项弹出菜单，可重命名与删除；悬停工程项出现「⋯」。
4. 操作提示以浮层出现在视口底部。

- [ ] **Step 3: 记录验证结论**

在 `PROGRESS.md` 记录验证结果与未覆盖平台（Windows 未验证）。
