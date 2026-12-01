# 工程列表拖拽排序 实现计划

> **执行要求**：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐个任务实施本计划，步骤用复选框（`- [ ]`）跟踪。

**目标**：让左侧项目栏的工程列表支持拖动手势与键盘方向键调整顺序，顺序写入本机 IndexedDB 并在刷新、导入导出后保持。

**架构**：`Project` 增加 `order` 字段承载顺序（与 `Track`、`Node` 同构），Dexie 升到 v3 并在升级钩子中按 `createdAt` 回填旧数据。排序规则放在纯函数层 `src/domain/projectOrder.ts`，状态层 `LedgerStore` 提供 `moveProject` / `shiftProject` 两个动作，界面层 `ProjectRail` 用自实现的 Pointer Events 拖拽（`src/ui/useProjectDrag.ts`）加手柄方向键，两条路径共用同一条 store 业务规则。

**技术栈**：React 19 + TypeScript + Vite + Dexie 4（IndexedDB）+ Vitest + @testing-library/react + Playwright。不新增任何运行时依赖。

## 全局约束

- 全部注释、文档、界面文案使用中文；代码标识符、文件名、第三方 API 名保持英文。
- 严格 TDD：先写失败测试并确认因缺少实现而失败，再写最小实现，最后重构。
- 不引入第三方拖拽库；拖拽用 Pointer Events 自实现。
- 拖拽反馈只用既有设计令牌（`--rule`、`--ink`、`--ink-faint`、`--rail-active`），不新增色值；动效只保留「拖起项抬升」与落点指示，均由用户操作触发。
- 窄屏（< 900px）工程列表收起为下拉选择，不提供拖拽入口，但顺序仍写入数据。
- 工程的 `order` 在任何时刻都必须是 `0..n-1` 的稠密排列。
- 每个任务结束创建一次中文提交，提交只包含该任务的改动。
- 任务 1 至任务 5 全部验证通过后，用 `git merge --no-ff` 合并回 `main`。

---

### Task 1 · 工程顺序字段与数据库迁移

**文件**：
- 修改 `src/domain/types.ts`（`Project` 增加 `order`）
- 修改 `src/data/db.ts`（Dexie v3 + 升级回填）
- 修改 `src/data/backup.ts`（旧备份缺 `order` 时补默认值）
- 修改 `src/data/repo.ts`（`listProjects` 按 `order` 排序）
- 修改 `src/ui/testHarness.ts`（`InMemoryRepo.listProjects` 同样按 `order` 排序）
- 新建 `tests/data/projectOrderMigration.test.ts`

**产出接口**：
- `Project` 类型新增必填字段 `order: number`
- `LedgerDb` 数据库版本升到 3，`projects` 索引为 `id, name, order, updatedAt`

- [ ] **步骤 1：写失败测试**

新建 `tests/data/projectOrderMigration.test.ts`：

```ts
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { createLedgerDb } from '@/data/db'
import type { Project } from '@/domain/types'

/** 造一个 v1 结构的旧库，里面的工程没有 order 字段 */
async function createLegacyDatabase(name: string): Promise<void> {
  const legacy = new Dexie(name)
  legacy.version(1).stores({
    projects: 'id, name, updatedAt',
    tracks: 'id, projectId, order',
    nodes: 'id, trackId, order, status',
    todos: 'id, nodeId, done',
    issues: 'id, nodeId, status',
  })
  await legacy.open()
  await legacy.table('projects').bulkPut([
    {
      id: 'p2',
      name: '乙工程',
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'p1',
      name: '甲工程',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ])
  await legacy.close()
}

describe('工程顺序字段迁移', () => {
  it('旧库升级后按创建时间回填稠密顺序', async () => {
    const name = `migration-${Date.now()}`
    await createLegacyDatabase(name)

    const db = createLedgerDb(name)
    const projects = (await db.projects.toArray()) as Project[]

    expect(projects.map((project) => [project.id, project.order])).toEqual([
      ['p1', 0],
      ['p2', 1],
    ])

    db.close()
    await Dexie.delete(name)
  })
})
```

- [ ] **步骤 2：运行测试确认失败**

运行：`npx vitest run tests/data/projectOrderMigration.test.ts`

预期：FAIL，旧库升级后 `project.order` 为 `undefined`。

- [ ] **步骤 3：给 `Project` 增加 `order` 字段**

修改 `src/domain/types.ts`，`Project` 改为：

```ts
export interface Project {
  id: string
  name: string
  description?: string
  /** 绑定的工程目录名；未绑定项目根目录时为空 */
  directoryName?: string
  /** 工程在项目栏中的展示顺序，稠密整数 0..n-1 */
  order: number
  createdAt: string
  updatedAt: string
}
```

- [ ] **步骤 4：数据库升到 v3 并回填旧数据**

修改 `src/data/db.ts`，在 `this.version(2)` 之后追加：

```ts
    this.version(3)
      .stores({
        projects: 'id, name, order, updatedAt',
      })
      .upgrade(async (tx) => {
        const table = tx.table('projects')
        const projects = (await table.toArray()) as Project[]
        // 按创建时间升序回填稠密顺序 0..n-1。
        // 升级前旧库的列表顺序实为 IndexedDB 主键 id 升序（id 是随机 UUID，与创建时间无关），
        // 因此升级后列表改为按创建时间展示，与升级前的主键顺序不同，属于用户可见的顺序变化。
        const sorted = [...projects].sort(compareByCreatedAt)
        await table.bulkPut(sorted.map((project, index) => ({ ...project, order: index })))
      })
```

时间比较用 `Date.parse` 解析真实时间戳再比较，避免 `localeCompare` 依赖 locale 排序规则（带时区偏移的时间戳按字符串比较不等于真实时间先后）：

```ts
/**
 * 按创建时间升序比较两个工程。
 *
 * 创建时间无法解析时退回到按字符串码位比较，保证比较结果确定。
 */
function compareByCreatedAt(a: Project, b: Project): number {
  const timeA = Date.parse(a.createdAt)
  const timeB = Date.parse(b.createdAt)
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
  }
  return timeA - timeB
}
```

- [ ] **步骤 5：旧备份缺 `order` 时补默认值**

修改 `src/data/backup.ts` 的 `normalizeBundle`，在工程字段校验之后插入：

```ts
  const normalizedProject = {
    ...(project as unknown as Project),
    // 旧版本备份没有 order 字段，先补 0 占位；按导入顺序重建 order 属后续任务范围。
    order: typeof project.order === 'number' ? project.order : 0,
  }
```

并把该函数结尾的 `project: project as unknown as Project` 改为 `project: normalizedProject`。

- [ ] **步骤 6：仓储按 `order` 返回工程**

修改 `src/data/repo.ts` 的 `listProjects`：

```ts
  async listProjects(): Promise<Project[]> {
    const projects = await this.db.projects.toArray()
    return projects.sort((a, b) => a.order - b.order)
  }
```

同时修改 `src/ui/testHarness.ts` 的 `InMemoryRepo.listProjects`：

```ts
  async listProjects(): Promise<Project[]> {
    return [...this.projects.values()].sort((a, b) => a.order - b.order)
  }
```

- [ ] **步骤 7：运行测试确认通过**

运行：`npx vitest run tests/data/projectOrderMigration.test.ts`

预期：PASS。

- [ ] **步骤 8：补齐 `Project` 构造处的 `order`**

运行：`npm run typecheck`

预期：报错，列出所有构造 `Project` 但缺 `order` 的位置。逐处补上：

- `src/ui/store.ts` 的 `createProject`：`order: this.state.projects.length`
- `tests/data/repo.test.ts`、`tests/data/backup.test.ts`、`tests/ui/store.test.ts` 等测试里的 `makeProject` 辅助函数：加 `order: 0`

再运行：`npm run test`

预期：全部通过。

- [ ] **步骤 9：提交**

```bash
git add src tests
git commit -m "为工程增加顺序字段与数据迁移"
```

---

### Task 2 · 工程排序领域规则与状态动作

**文件**：
- 新建 `src/domain/projectOrder.ts`
- 新建 `tests/domain/projectOrder.test.ts`
- 修改 `src/ui/store.ts`
- 修改 `tests/ui/store.test.ts`

**产出接口**：
- `sortProjects(projects: readonly Project[]): Project[]`
- `reindexProjects(projects: readonly Project[]): Project[]`
- `moveProjectOrder(projects: readonly Project[], projectId: string, targetIndex: number): Project[]`
- `LedgerStore.moveProject(projectId: string, targetIndex: number): ActionResult`
- `LedgerStore.shiftProject(projectId: string, offset: number): ActionResult`

- [ ] **步骤 1：写领域层失败测试**

新建 `tests/domain/projectOrder.test.ts`：

```ts
import { describe, expect, it } from 'vitest'
import { moveProjectOrder, reindexProjects, sortProjects } from '@/domain/projectOrder'
import type { Project } from '@/domain/types'

function makeProject(id: string, order: number): Project {
  return {
    id,
    name: id,
    order,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

describe('工程排序领域规则', () => {
  it('按 order 升序排序', () => {
    const projects = [makeProject('b', 1), makeProject('a', 0)]

    expect(sortProjects(projects).map((project) => project.id)).toEqual(['a', 'b'])
  })

  it('排序不修改传入的数组', () => {
    const projects = [makeProject('b', 1), makeProject('a', 0)]

    sortProjects(projects)

    expect(projects.map((project) => project.id)).toEqual(['b', 'a'])
  })

  it('重排为稠密整数', () => {
    const projects = [makeProject('a', 5), makeProject('b', 9)]

    expect(reindexProjects(projects).map((project) => project.order)).toEqual([0, 1])
  })

  it('把工程移到目标下标', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1), makeProject('c', 2)]

    const moved = moveProjectOrder(projects, 'a', 2)

    expect(moved.map((project) => project.id)).toEqual(['b', 'c', 'a'])
    expect(moved.map((project) => project.order)).toEqual([0, 1, 2])
  })

  it('目标下标越界时夹到有效范围', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1), makeProject('c', 2)]

    expect(moveProjectOrder(projects, 'a', 99).map((project) => project.id)).toEqual(['b', 'c', 'a'])
    expect(moveProjectOrder(projects, 'c', -5).map((project) => project.id)).toEqual(['c', 'a', 'b'])
  })

  it('工程不存在时保持原顺序', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1)]

    expect(moveProjectOrder(projects, 'x', 0).map((project) => project.id)).toEqual(['a', 'b'])
  })

  it('移动不修改传入的数组', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1)]

    moveProjectOrder(projects, 'a', 1)

    expect(projects.map((project) => project.id)).toEqual(['a', 'b'])
  })
})
```

- [ ] **步骤 2：运行测试确认失败**

运行：`npx vitest run tests/domain/projectOrder.test.ts`

预期：FAIL，找不到模块 `@/domain/projectOrder`。

- [ ] **步骤 3：实现领域层纯函数**

新建 `src/domain/projectOrder.ts`：

```ts
import type { Project } from './types'

/**
 * 按 order 升序排序工程。
 *
 * 返回新数组，不修改传入的数组。
 */
export function sortProjects(projects: readonly Project[]): Project[] {
  return [...projects].sort((a, b) => a.order - b.order)
}

/**
 * 把 order 重排为稠密整数 0..n-1。
 *
 * 顺序已经正确时保留原对象，避免无意义的对象复制。
 */
export function reindexProjects(projects: readonly Project[]): Project[] {
  return projects.map((project, index) =>
    project.order === index ? project : { ...project, order: index },
  )
}

/**
 * 把指定工程移到目标下标。
 *
 * targetIndex 是「移除被移动工程后」的列表下标，取值范围 0..n-1；
 * 越界时夹到有效范围。工程不存在时保持原顺序。
 */
export function moveProjectOrder(
  projects: readonly Project[],
  projectId: string,
  targetIndex: number,
): Project[] {
  const source = projects.find((project) => project.id === projectId)
  if (!source) return [...projects]

  const others = projects.filter((project) => project.id !== projectId)
  if (others.length === 0) return [...projects]

  const index = Math.max(0, Math.min(targetIndex, others.length))
  const reordered = [...others]
  reordered.splice(index, 0, source)

  return reindexProjects(reordered)
}
```

- [ ] **步骤 4：运行测试确认通过**

运行：`npx vitest run tests/domain/projectOrder.test.ts`

预期：PASS。

- [ ] **步骤 5：写状态层失败测试**

在 `tests/ui/store.test.ts` 末尾追加：

```ts
describe('工程排序', () => {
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
```

- [ ] **步骤 6：运行测试确认失败**

运行：`npx vitest run tests/ui/store.test.ts`

预期：FAIL，报错为 `store.moveProject is not a function`。

- [ ] **步骤 7：实现状态层动作**

修改 `src/ui/store.ts`：

文件顶部导入：

```ts
import { moveProjectOrder, reindexProjects, sortProjects } from '@/domain/projectOrder'
```

`load()` 中把 `const projects = await this.repo.listProjects()` 改为：

```ts
    const projects = sortProjects(await this.repo.listProjects())
```

`createProject()` 中的工程对象改为：

```ts
    const project: Project = {
      id: generateId(),
      name: trimmed,
      order: this.state.projects.length,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
```

`deleteProject()` 中，把 `const remainingProjects = this.state.projects.filter((p) => p.id !== projectId)` 改为：

```ts
    // 删除后把剩余工程的 order 重排为稠密整数，避免后续新建时出现重复。
    const previousOrders = new Map(this.state.projects.map((p) => [p.id, p.order]))
    const remainingProjects = reindexProjects(
      this.state.projects.filter((p) => p.id !== projectId),
    )
```

并在 `this.setState(...)` **之后**、该方法的 `this.enqueue(() => this.repo.deleteProjectCascade(projectId))` 之前，为顺序发生变化的工程排队落盘：

```ts
    // 顺序发生变化的工程需要落盘，否则删除后再新建会出现重复 order。
    for (const remaining of remainingProjects) {
      if (previousOrders.get(remaining.id) !== remaining.order) {
        this.enqueue(() => this.repo.putProject(remaining))
      }
    }
```

注意：`setState` 会同步替换 `this.state`，因此「移动前的顺序」必须在 `setState` 之前采集，否则比较结果恒为相等、落盘队列会永远为空。仓库既有的 `deleteTrack` 重排落盘写法与此一致。

`importBundles()` 改为按导入顺序重建 `order`：

```ts
  async importBundles(bundles: readonly ProjectBundle[]): Promise<void> {
    await this.flush()
    // 导入顺序即展示顺序，重建 order 避免与既有数据撞号。
    const ordered = bundles.map((bundle, index) => ({
      ...bundle,
      project: { ...bundle.project, order: index },
    }))
    await this.repo.replaceAll(ordered)
    await this.load()
  }
```

在「工程」小节末尾追加两个动作：

```ts
  /** 拖拽落点提交：把工程移到目标下标 */
  moveProject(projectId: string, targetIndex: number): ActionResult {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return { ok: false, error: '工程不存在' }

    const moved = moveProjectOrder(this.state.projects, projectId, targetIndex)

    // 顺序没有变化时不写盘，避免无意义的写入。
    const before = this.state.projects.map((p) => p.id).join(',')
    const after = moved.map((p) => p.id).join(',')
    if (before === after) return { ok: true }

    this.setState({ projects: moved })

    // 只落盘顺序真正变化的工程。
    const previousOrders = new Map(this.state.projects.map((p) => [p.id, p.order]))
    for (const updated of moved) {
      if (previousOrders.get(updated.id) !== updated.order) {
        this.enqueue(() => this.repo.putProject(updated))
      }
    }
    return { ok: true }
  }

  /** 键盘上下移动工程：offset 为 -1 或 1 */
  shiftProject(projectId: string, offset: number): ActionResult {
    const index = this.state.projects.findIndex((p) => p.id === projectId)
    if (index < 0) return { ok: false, error: '工程不存在' }

    const target = index + offset
    if (target < 0 || target > this.state.projects.length - 1) {
      return { ok: false, error: '已经在边界位置' }
    }

    return this.moveProject(projectId, target)
  }
```

- [ ] **步骤 8：运行测试确认通过**

运行：`npx vitest run tests/ui/store.test.ts tests/domain/projectOrder.test.ts`

预期：PASS。

- [ ] **步骤 9：提交**

```bash
git add src tests
git commit -m "实现工程排序领域规则与状态动作"
```

---

### Task 3 · 工程列表拖拽与键盘排序

**文件**：
- 新建 `src/ui/useProjectDrag.ts`
- 修改 `src/ui/components/ProjectRail.tsx`
- 修改 `src/ui/App.tsx`
- 修改 `src/styles/app.css`
- 修改 `vitest.setup.ts`
- 新建 `tests/ui/projectDrag.test.tsx`
- 修改 `tests/ui/projectRail.test.tsx`

**产出接口**：
- `useProjectDrag(options): UseProjectDrag`，提供 `listRef`、`draggingId`、`previewIds` 与四个指针事件处理函数
- `ProjectRail` 新增属性 `onMoveProject(projectId, targetIndex)` 与 `onShiftProject(projectId, offset)`

- [ ] **步骤 1：补 PointerEvent 垫片**

修改 `vitest.setup.ts`，追加：

```ts
// jsdom 没有原生 PointerEvent，拖拽用例需要一个最小可用实现。
if (typeof globalThis.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number
    readonly pointerType: string
    readonly isPrimary: boolean

    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params)
      this.pointerId = params.pointerId ?? 1
      this.pointerType = params.pointerType ?? 'mouse'
      this.isPrimary = params.isPrimary ?? true
    }
  }

  globalThis.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent
}
```

- [ ] **步骤 2：写拖拽失败测试**

新建 `tests/ui/projectDrag.test.tsx`：

```tsx
import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/**
 * 给工程项伪造位置。
 *
 * jsdom 不做布局，getBoundingClientRect 恒返回零值，
 * 拖拽落点计算需要真实的高度，这里按工程顺序伪造固定高度。
 */
function stubEntryRects(): () => void {
  const original = Element.prototype.getBoundingClientRect

  Element.prototype.getBoundingClientRect = function (this: Element) {
    const element = this as HTMLElement
    const order = Number(element.dataset.projectOrder ?? '0')
    const top = order * 40
    return {
      x: 0,
      y: top,
      top,
      bottom: top + 40,
      left: 0,
      right: 200,
      width: 200,
      height: 40,
      toJSON: () => ({}),
    } as DOMRect
  }

  return () => {
    Element.prototype.getBoundingClientRect = original
  }
}

describe('工程列表拖拽排序', () => {
  const restores: Array<() => void> = []

  afterEach(() => {
    while (restores.length > 0) restores.pop()?.()
  })

  it('拖动手柄把工程拖到目标位置', async () => {
    restores.push(stubEntryRects())
    const harness = createTestHarness()
    harness.createProject('甲工程')
    harness.createProject('乙工程')
    await harness.flush()

    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 甲工程' })
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 70 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 70 })

    await harness.flush()

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['乙工程', '甲工程'])
  })

  it('拖拽中途取消不改变顺序', async () => {
    restores.push(stubEntryRects())
    const harness = createTestHarness()
    harness.createProject('甲工程')
    harness.createProject('乙工程')
    await harness.flush()

    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 甲工程' })
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 70 })
    fireEvent.pointerCancel(handle, { pointerId: 1 })

    await harness.flush()

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['甲工程', '乙工程'])
  })
})
```

- [ ] **步骤 3：运行测试确认失败**

运行：`npx vitest run tests/ui/projectDrag.test.tsx`

预期：FAIL，找不到可访问名为「拖动 甲工程」的按钮。

- [ ] **步骤 4：实现拖拽 hook**

新建 `src/ui/useProjectDrag.ts`：

```ts
import { useCallback, useRef, useState } from 'react'
import type { Project } from '@/domain/types'

/** 拖拽 hook 的入参 */
export interface UseProjectDragOptions {
  /** 工程按当前展示顺序排列 */
  projects: readonly Project[]
  /** 落点提交，targetIndex 是移除被拖动工程后的下标 */
  onMove: (projectId: string, targetIndex: number) => void
}

/** 拖拽 hook 的返回值 */
export interface UseProjectDrag {
  /** 工程列表容器，拖拽时用于测量各项位置 */
  listRef: React.RefObject<HTMLUListElement | null>
  /** 正在拖动的工程 id */
  draggingId: string | null
  /** 拖拽中的预览顺序（工程 id 列表），null 表示不在拖拽 */
  previewIds: string[] | null
  /** 手柄按下 */
  onHandlePointerDown: (event: React.PointerEvent<HTMLButtonElement>, projectId: string) => void
  /** 手柄移动 */
  onHandlePointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void
  /** 手柄抬起 */
  onHandlePointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void
  /** 拖拽取消 */
  onHandlePointerCancel: () => void
}

/**
 * 工程列表的拖拽排序。
 *
 * 用 Pointer Events 自实现，不引入第三方拖拽库：
 * 按下手柄后捕获指针，拖动过程中按指针位置计算落点并给出预览顺序，
 * 松手时提交最终下标，取消或指针中断时放弃本次拖拽。
 */
export function useProjectDrag({ projects, onMove }: UseProjectDragOptions): UseProjectDrag {
  const listRef = useRef<HTMLUListElement | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [previewIds, setPreviewIds] = useState<string[] | null>(null)
  /** 当前落点下标 */
  const targetRef = useRef(0)

  /** 按指针位置计算落点下标（移除被拖动工程后的下标） */
  const computeTargetIndex = useCallback((clientY: number, dragging: string): number => {
    const list = listRef.current
    if (!list) return 0

    const others = Array.from(
      list.querySelectorAll<HTMLElement>('.project-rail__entry'),
    ).filter((element) => element.dataset.projectId !== dragging)

    for (let index = 0; index < others.length; index += 1) {
      const rect = others[index]?.getBoundingClientRect()
      if (!rect) continue
      if (clientY < rect.top + rect.height / 2) return index
    }
    return others.length
  }, [])

  const onHandlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, projectId: string) => {
      if (event.button !== 0) return

      const element = event.currentTarget
      // jsdom 等环境没有指针捕获能力，缺失时按普通指针事件处理。
      if (typeof element.setPointerCapture === 'function') {
        element.setPointerCapture(event.pointerId)
      }

      targetRef.current = 0
      setDraggingId(projectId)
      setPreviewIds(projects.map((project) => project.id))
    },
    [projects],
  )

  const onHandlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const dragging = draggingId
      if (!dragging) return

      const target = computeTargetIndex(event.clientY, dragging)
      targetRef.current = target

      const others = projects.filter((project) => project.id !== dragging).map((p) => p.id)
      setPreviewIds([...others.slice(0, target), dragging, ...others.slice(target)])
    },
    [computeTargetIndex, draggingId, projects],
  )

  const onHandlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const element = event.currentTarget
      if (
        typeof element.releasePointerCapture === 'function' &&
        typeof element.hasPointerCapture === 'function' &&
        element.hasPointerCapture(event.pointerId)
      ) {
        element.releasePointerCapture(event.pointerId)
      }

      const dragging = draggingId
      setDraggingId(null)
      setPreviewIds(null)
      if (!dragging) return

      onMove(dragging, targetRef.current)
    },
    [draggingId, onMove],
  )

  const onHandlePointerCancel = useCallback(() => {
    setDraggingId(null)
    setPreviewIds(null)
  }, [])

  return {
    listRef,
    draggingId,
    previewIds,
    onHandlePointerDown,
    onHandlePointerMove,
    onHandlePointerUp,
    onHandlePointerCancel,
  }
}
```

- [ ] **步骤 5：给 `ProjectRail` 加手柄、键盘与预览**

修改 `src/ui/components/ProjectRail.tsx`：

顶部导入：

```ts
import { useMemo, useRef, useState } from 'react'
import { useProjectDrag } from '@/ui/useProjectDrag'
```

`ProjectRailProps` 增加：

```ts
  /** 拖拽落点提交 */
  onMoveProject: (projectId: string, targetIndex: number) => void
  /** 键盘上下移动工程 */
  onShiftProject: (projectId: string, offset: number) => { ok: boolean; error?: string }
```

组件参数解构处同步增加 `onMoveProject`、`onShiftProject`。

在组件内部追加状态与拖拽：

```ts
  /** 键盘移动后的播报文案 */
  const [announcement, setAnnouncement] = useState('')

  const drag = useProjectDrag({
    projects,
    onMove: (projectId, targetIndex) => onMoveProject(projectId, targetIndex),
  })

  /** 拖拽预览顺序，没有预览时用传入顺序 */
  const ordered = useMemo(() => {
    if (!drag.previewIds) return projects
    const byId = new Map(projects.map((project) => [project.id, project]))
    return drag.previewIds
      .map((id) => byId.get(id))
      .filter((project): project is Project => Boolean(project))
  }, [drag.previewIds, projects])

  /** 手柄上用方向键移动工程 */
  function handleHandleKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    project: Project,
  ) {
    if (event.key === 'Escape') {
      drag.onHandlePointerCancel()
      return
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return

    event.preventDefault()
    const offset = event.key === 'ArrowUp' ? -1 : 1
    const result = onShiftProject(project.id, offset)
    if (!result.ok) {
      setAnnouncement(result.error ?? '无法移动')
      return
    }

    const index = projects.findIndex((item) => item.id === project.id)
    setAnnouncement(
      `已将「${project.name}」移动到第 ${index + offset + 1} 位，共 ${projects.length} 个工程`,
    )
  }
```

把 `<ul className="project-rail__list">` 内的渲染改为：

```tsx
      <ul
        className={
          drag.draggingId ? 'project-rail__list project-rail__list--dragging' : 'project-rail__list'
        }
        ref={drag.listRef}
      >
        {ordered.map((project) => (
          <li
            key={project.id}
            className={
              project.id === drag.draggingId
                ? 'project-rail__entry project-rail__entry--dragging'
                : 'project-rail__entry'
            }
            data-project-id={project.id}
            data-project-order={project.order}
          >
            <button
              type="button"
              className={
                project.id === selectedProjectId
                  ? 'project-rail__item project-rail__item--active'
                  : 'project-rail__item'
              }
              aria-current={project.id === selectedProjectId ? 'true' : undefined}
              onClick={() => onSelect(project.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                setGearOpen(false)
                setMenu({
                  projectId: project.id,
                  anchor: { kind: 'point', x: event.clientX, y: event.clientY },
                })
              }}
            >
              {project.name}
            </button>

            <button
              type="button"
              className="project-rail__handle"
              aria-label={`拖动 ${project.name}`}
              onPointerDown={(event) => drag.onHandlePointerDown(event, project.id)}
              onPointerMove={drag.onHandlePointerMove}
              onPointerUp={drag.onHandlePointerUp}
              onPointerCancel={drag.onHandlePointerCancel}
              onKeyDown={(event) => handleHandleKeyDown(event, project)}
            >
              ⠿
            </button>

            <button
              type="button"
              className="project-rail__more"
              aria-label={`${project.name} 的更多操作`}
              aria-haspopup="menu"
              onClick={(event) => {
                setGearOpen(false)
                const element = event.currentTarget
                setMenu((current) =>
                  current?.projectId === project.id
                    ? null
                    : { projectId: project.id, anchor: { kind: 'element', element } },
                )
              }}
            >
              ⋯
            </button>
          </li>
        ))}
      </ul>
```

在 `<nav>` 内部末尾（`</nav>` 之前）追加播报区域：

```tsx
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
```

- [ ] **步骤 6：在 `App` 中接线**

修改 `src/ui/App.tsx`，`<ProjectRail ... />` 的属性中增加：

```tsx
        onMoveProject={(projectId, targetIndex) => {
          store.moveProject(projectId, targetIndex)
          void store.flush()
        }}
        onShiftProject={(projectId, offset) => {
          const result = store.shiftProject(projectId, offset)
          if (result.ok) void store.flush()
          return result
        }}
```

- [ ] **步骤 7：补样式**

修改 `src/styles/app.css`，在 `.project-rail__more` 相关样式之后插入：

```css
.project-rail__handle {
  flex: 0 0 auto;
  background: none;
  border: none;
  padding: 2px 4px;
  font-size: 13px;
  line-height: 1;
  color: var(--ink-faint);
  opacity: 0;
  cursor: grab;
  /* 触屏拖动时不让页面跟着滚动 */
  touch-action: none;
}

.project-rail__entry:hover .project-rail__handle,
.project-rail__handle:focus-visible {
  opacity: 1;
}

/* 触屏设备没有悬停，直接显示拖动手柄 */
@media (hover: none) {
  .project-rail__handle {
    opacity: 1;
  }
}

.project-rail__entry--dragging .project-rail__item {
  opacity: 0.45;
}

.project-rail__list--dragging {
  user-select: none;
  cursor: grabbing;
}

/* 仅供读屏使用的文本 */
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
```

- [ ] **步骤 8：运行拖拽测试确认通过**

运行：`npx vitest run tests/ui/projectDrag.test.tsx`

预期：PASS。

- [ ] **步骤 9：补键盘与无障碍测试**

在 `tests/ui/projectRail.test.tsx` 末尾追加：

```tsx
describe('工程列表排序交互', () => {
  it('每个工程项都有拖动手柄与无障碍名', async () => {
    const harness = createTestHarness()
    harness.createProject('滨江厂房改造')
    await harness.flush()
    render(<App harness={harness} />)

    expect(screen.getByRole('button', { name: '拖动 滨江厂房改造' })).toBeInTheDocument()
  })

  it('手柄聚焦后用方向键下移工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowDown}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程二', '工程一'])
  })

  it('手柄聚焦后用方向键上移工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程二' })
    handle.focus()
    await user.keyboard('{ArrowUp}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程二', '工程一'])
  })

  it('在边界按方向键不移动', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowUp}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程一', '工程二'])
  })

  it('移动后通过 live region 播报新位置', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    const { container } = render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowDown}')

    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '已将「工程一」移动到第 2 位，共 2 个工程',
    )
  })
})
```

- [ ] **步骤 10：运行测试确认通过**

运行：`npx vitest run tests/ui/projectRail.test.tsx tests/ui/projectDrag.test.tsx`

预期：PASS。

注意：`user.click` 会派发 `pointerdown`，可能被拖拽逻辑接管，因此键盘用例统一用 `handle.focus()` 再 `user.keyboard(...)`，避免点击被当作拖拽起点。

- [ ] **步骤 11：运行全量测试与类型检查**

运行：`npm run test` 与 `npm run typecheck`

预期：全部通过。

- [ ] **步骤 12：在浏览器里验证真实拖拽**

运行 `npm run dev`，在浏览器打开应用，新建两个工程，用鼠标拖动 `⠿` 手柄把第一个工程拖到第二个下方，确认：

- 拖动时被拖项半透明，其他工程让位；
- 松手后顺序改变；
- 刷新页面后顺序保持；
- 聚焦手柄后按 ↑/↓ 也能移动，并有播报。

- [ ] **步骤 13：提交**

```bash
git add src tests vitest.setup.ts
git commit -m "实现工程列表拖拽与键盘排序"
```

---

### Task 4 · 端到端验收

**文件**：
- 修改 `tests/e2e/app.spec.ts`

**产出接口**：无新增生产代码接口，只增加一条端到端用例。

- [ ] **步骤 1：写端到端用例**

在 `tests/e2e/app.spec.ts` 末尾追加：

```ts
test('拖拽可以调整工程顺序并在刷新后保持', async ({ page }) => {
  await resetApp(page)

  // 新建两个工程
  for (const name of ['甲工程', '乙工程']) {
    await page.getByRole('button', { name: '新建工程' }).click()
    await page.getByLabel('工程名称').fill(name)
    await page.getByRole('button', { name: '创建工程' }).click()
    await page.waitForTimeout(100)
  }

  expect(await page.locator('.project-rail__item').allTextContents()).toEqual([
    '甲工程',
    '乙工程',
  ])

  // 把甲工程拖到乙工程下方
  const handle = page.getByRole('button', { name: '拖动 甲工程' })
  const box = await handle.boundingBox()
  if (!box) throw new Error('找不到拖动手柄')

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 12 })
  await page.mouse.up()

  await expect
    .poll(() => page.locator('.project-rail__item').allTextContents())
    .toEqual(['乙工程', '甲工程'])

  // 等数据落库后刷新，顺序应当保持
  await page.waitForTimeout(300)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect
    .poll(() => page.locator('.project-rail__item').allTextContents())
    .toEqual(['乙工程', '甲工程'])
})
```

- [ ] **步骤 2：补一条真实浏览器迁移验证**

单元测试用的 `fake-indexeddb` 不等于真实 Chromium 的升级路径，必须在真浏览器里验证一次 v1 → v3 升级：

```ts
test('旧库在真实浏览器中升级后顺序稠密', async ({ page }) => {
  // 先拦掉应用脚本，造一个 v1 结构的旧库，避免应用先建出 v3 库
  await page.route('**/*.js', (route) => route.abort())
  await page.goto('/')

  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('project-ledger', 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('projects', 'readwrite')
        const store = tx.objectStore('projects')
        store.put({
          id: 'b',
          name: '乙工程',
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        })
        store.put({
          id: 'a',
          name: '甲工程',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
  })

  // 放开脚本后重新打开应用，由 Dexie 触发 v1 → v3 升级
  await page.unroute('**/*.js')
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  await expect
    .poll(() => page.locator('.project-rail__item').allTextContents())
    .toEqual(['甲工程', '乙工程'])
})
```

若拦脚本的做法在当前预览构建下不稳定（找不到脚本 URL），改为在 `page.addInitScript` 中先建 v1 库并让应用延后打开；无论哪种方式，都要保证应用首次打开时数据库仍是 v1。

- [ ] **步骤 3：运行端到端测试**

运行：`npx playwright test tests/e2e/app.spec.ts`

预期：全部 PASS。若拖拽用例失败，先确认是拖拽位移不足（把 `+ 60` 调大）或数据未落库（把等待时间调长），再判断是否为实现缺陷。

- [ ] **步骤 4：运行完整端到端测试**

运行：`npx playwright test`

预期：全部通过。

- [ ] **步骤 5：提交**

```bash
git add tests/e2e/app.spec.ts
git commit -m "补齐工程排序端到端验收"
```

---

### Task 5 · 同步需求与设计文档

**文件**：
- 修改 `docs/requirements.md`
- 修改 `DESIGN.md`
- 修改 `PLANS.md`
- 修改 `PROGRESS.md`
- 修改 `MEMORY.md`

**产出接口**：无代码接口，只维护文档一致性。

- [ ] **步骤 1：更新需求文档**

在 `docs/requirements.md`：

1. 「3.1 实体定义」的 `Project` 块改为：

```
Project {
  id: string
  name: string              // 必填，非空
  description?: string
  directoryName?: string    // 绑定的工程目录名；未绑定项目根目录时为空
  order: number             // 工程在项目栏中的展示顺序，稠密整数 0..n-1
  createdAt: string         // ISO 时间戳
  updatedAt: string         // ISO 时间戳
}
```

2. 在「5.7 项目目录同步」之后新增小节：

```markdown
### 5.8 调整工程顺序

- 工程顺序由 `Project.order` 承载，任何时刻都是 `0..n-1` 的稠密排列。
- 工程可在项目栏中拖动调整顺序；拖动不改变任何节点状态与推进规则。
- 键盘用户可在拖动手柄上用 ↑/↓ 逐位移动，与拖动等价。
- 新建工程追加到末尾；删除工程后剩余工程的 `order` 重排为 `0..n-1`。
- 导入数据后按导入顺序重建 `order`；导出的备份包含 `order`。
- 旧版本数据升级时按 `createdAt` 升序回填 `order`；升级前列表是随机主键顺序，升级后按创建时间排列。
- 窄屏下工程列表收起为下拉选择，不提供排序入口，顺序仍保留在数据中。
```

3. 「6.1.1 项目栏行为」追加一条：

```markdown
- 工程项可拖动调整顺序；拖动手柄与「⋯」按钮并列，键盘可在手柄上用 ↑/↓ 移动。
```

4. 「8.2 界面验收」追加一条：

```markdown
8. 项目栏工程列表可拖动排序，键盘可用 ↑/↓ 移动；刷新后顺序保持。
```

5. 顶部版本行改为 `v2.0`，版本说明里补上「新增工程列表排序」。

- [ ] **步骤 2：更新设计文档**

在 `DESIGN.md`：

1. 「3.2 项目栏」的表格追加一行：

```markdown
| 拖动手柄 | 项目项左侧的 `⠿` 按钮，悬停项目项或聚焦时显示，触屏设备常显；无障碍名为「拖动 工程名」；`touch-action: none` 防止触屏滚动干扰；聚焦时用 ↑/↓ 移动工程 |
```

2. 在「4.9 工程菜单」之后、「4.10 齿轮面板」之前新增小节，并把后续小节编号顺延（`4.10 齿轮面板` → `4.11`，`4.11 提示浮层` → `4.12`）：

```markdown
### 4.10 调整工程顺序

- 工程项左侧显示点状拖动手柄 `⠿`，按住手柄拖动可调整工程顺序。
- 拖动时被拖项半透明抬升，其他工程让位；松手落盘，指针中断或按 `Esc` 放弃本次拖动。
- 手柄是真实按钮，可用 `Tab` 聚焦；聚焦后按 `↑`/`↓` 逐位移动工程，到达边界时不再移动。
- 每次移动通过 `aria-live` 播报「已将「工程名」移动到第 N 位，共 M 个工程」。
- 窄屏下工程列表收起为下拉选择，不提供排序入口，顺序仍保留在数据中。
```

3. 「6.1 键盘」表格追加一行：

```markdown
| `↑` / `↓` | 在拖动手柄聚焦时上移 / 下移工程，到达边界时不再移动 |
```

- [ ] **步骤 3：更新任务清单与进度**

在 `PLANS.md` 追加节点记录（沿用既有节点格式），把本次工作节点写成已完成并勾选：

```markdown
### 节点 24 · 工程列表拖拽排序

- [x] `Project` 增加 `order` 字段，数据库升 v3 并回填旧数据
- [x] 领域层提供排序、重排与移动纯函数
- [x] `LedgerStore` 提供 `moveProject` / `shiftProject`
- [x] 项目栏支持拖动手柄与 ↑/↓ 键盘排序
- [x] 拖拽与键盘路径共用同一套顺序规则

**测试用例**：
- [x] 旧库升级后 `order` 稠密且与升级前顺序一致
- [x] 排序、重排、移动与越界处理正确
- [x] 新建落末尾、删除后重排落盘、导入后重建
- [x] 拖拽落点正确、取消不改变顺序
- [x] 方向键移动、边界不移动、位置播报
- [x] 浏览器实机拖拽顺畅，刷新后顺序保持
```

在 `PROGRESS.md` 的已完成节点表中登记本节点，并把当前所在节点更新为「全部节点已完成，等待合并回主干」。

- [ ] **步骤 4：记录架构决策**

在 `MEMORY.md` 追加一条决策记录：

```markdown
## 工程排序由 Project.order 承载（2026-12-01）

- 决定：工程的展示顺序存放在 `Project.order` 字段，与 `Track.order`、`Node.order` 保持同构，数据库升到 v3。
- 理由：顺序与实体同表，避免另设顺序表；与既有路线、节点的排序约定一致，迁移、导入导出规则统一。
- 后果：`Project` 类型新增必填字段，所有构造工程的地方都要给 `order`；旧库升级需在 Dexie 升级钩子中按 `createdAt` 回填。
```

- [ ] **步骤 5：运行全量校验**

运行：`npm run test`、`npm run typecheck`、`npm run build`

预期：全部通过。

- [ ] **步骤 6：提交**

```bash
git add docs DESIGN.md PLANS.md PROGRESS.md MEMORY.md
git commit -m "同步工程排序相关需求与设计文档"
```

---

### Task 6 · 合并回主干

**文件**：无文件改动，只有 Git 操作。

- [ ] **步骤 1：确认分支状态**

运行：`git status` 与 `git log --oneline main..HEAD`

预期：工作区干净，分支上有设计文档提交与任务 1 至任务 5 的提交。

- [ ] **步骤 2：合并回 main**

运行：

```bash
git checkout main
git merge --no-ff feat/project-rail-reorder -m "合并分支 feat/project-rail-reorder：工程列表拖拽排序"
```

预期：合并成功，无冲突。

- [ ] **步骤 3：在 main 上复验**

运行：`npm run test && npm run typecheck && npm run build`

预期：全部通过。

- [ ] **步骤 4：汇报**

汇报改动内容、验证方式，以及未能验证的平台或情形（本次仅在 macOS 验证，Windows 未验证），并说明合并提交号。
