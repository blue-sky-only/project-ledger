# 工程归档 · 设计文档

- 日期：2026-12-02
- 分支：`main`
- 状态：已确认

## 1. 背景与目标

左侧项目栏的工程目前只有两个管理动作：重命名与删除。删除是不可撤销的级联硬删除，确认文案明说「此操作不可撤销」。

于是最常见的收尾场景没有归宿：工程真的做完了，想留着记录但又不想它一直占着项目栏。留着碍眼，删掉就永久丢失。

本次引入「归档」作为工程生命周期的第三个状态——可撤销、从工作区完全隐藏、数据完整保留——并在设置里提供归档管理页，支持恢复与彻底删除。

### 1.1 现状核实

本仓库此前**没有**任何归档实现，这是全新建设而非补一个按钮：

- `Project`（`src/domain/types.ts`）无生命周期字段，只有 `id / name / description? / directoryName? / order / createdAt / updatedAt`。
- 全库无 `archived` / `已归档` / `彻底删除` 命中；`MEMORY.md` 里「便于按工程单独归档」一句描述的是磁盘目录布局，不是功能。
- `GearPanel`（设置面板）只有外观、项目目录、备份三组，无归档入口。
- 应用无路由，`App.tsx` 是单页 SPA，靠条件渲染切换内容。

### 1.2 明确不做

- 不做「全部完成」时的自动归档提示，归档始终是用户主动操作。
- 不给归档工程填写归档理由，字段保持最小。
- 不实现归档工程的只读查看模式，恢复前完全不可见。
- 不改动工程排序（节点 24/25）的任何行为。
- 不做归档工程的批量操作。

## 2. 数据模型

### 2.1 `Project` 增加可选字段

```ts
export interface Project {
  id: string
  name: string
  description?: string
  directoryName?: string
  /** 工程在项目栏中的展示顺序，稠密整数 0..n-1 */
  order: number
  createdAt: string
  updatedAt: string
  /** 归档时间；字段缺失表示工程未归档 */
  archivedAt?: string
}
```

选 `archivedAt?: string` 而非 `status: 'active' | 'archived'`，理由有三：

1. **无需数据迁移**：旧库记录天然满足「无 `archivedAt` = 未归档」，`src/data/db.ts` 一行不改。对比 `order` 当初就踩过旧库缺字段的坑（v2→v3 写了回填钩子），`archivedAt` 刻意避开同类问题。
2. **携带归档时间**：归档页要显示「归档于 …」，用状态枚举得再加一个字段。
3. **可选字段天然向后兼容**：备份文件格式版本保持 v1，旧备份导入后视为未归档。

### 2.2 状态拆成两个集合

`LedgerState` 增加 `archivedProjects: Project[]`：

| 集合 | 含义 | `order` 语义 |
| --- | --- | --- |
| `projects` | 活动工程，项目栏显示的就是它 | 稠密 `0..n-1`（既有不变式不变） |
| `archivedProjects` | 归档工程，只在归档页显示 | 稠密 `0..n-1`，表示归档先后 |

**为什么拆而不是一个数组加过滤**：`state.projects` 现在被当作「活动工程有序列表」使用，`order` 稠密不变式与 `moveProject` / `shiftProject` / `createProject` / `deleteProject` 的下标计算全部建立在它上面。拆成两个集合后这四处**一行都不用改**，节点 24/25 的拖拽排序与键盘排序零风险。

代价是三处收口：

| 位置 | 改动 |
| --- | --- |
| `store.load()` | `partitionProjects` 拆分后各自排序 |
| `store.importBundles()` | 活动与归档各自重建 `order` |
| `groupIntoBundles()` | 合并两组后分组 |

`store.importBundles()` 落库后走 `load()`，拆分自动生效。

## 3. 领域层

新增 `src/domain/archive.ts`，只含纯函数，不依赖 React 与 IndexedDB：

| 函数 | 职责 |
| --- | --- |
| `isArchived(project)` | 按 `archivedAt` 有无判定归档状态 |
| `partitionProjects(projects)` | 把工程拆成活动与归档两组 |
| `sortArchivedProjects(projects)` | 归档工程按归档先后倒序（最近归档在前） |

归档工程的 `order` 表示归档先后，与活动工程的展示顺序含义不同，因此两组各自排序，不共用一套 `order` 空间。

## 4. 状态层

`LedgerStore` 增加三个动作，写入路径与既有 `deleteProject` 一致：先更新内存快照，再排队落盘。

| 动作 | 行为 | 落盘 |
| --- | --- | --- |
| `archiveProject(projectId)` | 从 `projects` 移出写入 `archivedProjects`，打 `archivedAt`，活动工程 `order` 重排为稠密 | `putProject(归档对象)` + 顺序变化的工程逐个 `putProject` |
| `restoreProject(projectId)` | 从 `archivedProjects` 移回 `projects`，清 `archivedAt`，追加到活动列表末尾 | `putProject(恢复对象)` + 顺序变化的工程 |
| `purgeProject(projectId)` | 彻底删除归档工程，级联清掉其路线、节点、代办、问题 | `deleteProjectCascade` |

细节：

- `archiveProject` 若归档的是当前选中工程，自动改选剩余第一个活动工程；没有活动工程时回到空状态（与 `deleteProject` 一致）。
- `restoreProject` 用解构剔除 `archivedAt` 字段本身，而非置为 `undefined`，避免把「未归档」表达成一个显式空值。
- `purgeProject` 只接受归档工程；活动工程没有「彻底删除」入口，仍走既有的 `deleteProject`。
- 错误文案区分两类：`archiveProject` 对标既有工程操作用「工程不存在」，`restoreProject` 与 `purgeProject` 用「归档工程不存在」。

## 5. 交互设计

### 5.1 工程菜单

工程菜单从两项变三项：

```
滨江厂房改造
─────────────
重命名工程
归档工程        ← 新增，普通色
删除工程        ← 保持 --recheck 危险色
```

归档可撤销，因此不用危险色；删除不可撤销，维持既有着色。

点击「归档工程」**立即执行**，不二次确认、不填理由，只弹提示「已归档「X」」。

### 5.2 设置面板

在「备份」分组前新增「归档」分组：

```
归档
─────────────
已归档（2 个工程）
```

文案带数量，用户不点进去也知道有没有东西可看。该项始终显示，归档数为 0 时点开是空状态。

### 5.3 归档页

新增 `src/ui/components/ArchivePage.tsx`。全屏覆盖层（`position: fixed; inset: 0`），盖住整个应用包括左栏——它是独立视图，不是弹窗。

```
┌────────────────────────────────────────────┐
│ 归档工程                              [×]  │
├────────────────────────────────────────────┤
│ 滨江厂房改造                               │
│ 归档于 2026-12-02 15:04 · 3 条路线 · 11 个节点 │
│                          [恢复]  [彻底删除] │
├────────────────────────────────────────────┤
│ 老厂区管网改造                             │
│ 归档于 2026-11-20 09:31 · 1 条路线 · 4 个节点  │
│                          [恢复]  [彻底删除] │
└────────────────────────────────────────────┘
```

- 标题「归档工程」，右上角复用 `CloseButton`（无障碍名「关闭归档页」）。
- 每项两个操作：
  - 「恢复」→ `restoreProject` → 提示「已恢复「X」」，工程回到项目栏末尾。
  - 「彻底删除」→ 二次确认（复用 `ConfirmDialog`）：标题「彻底删除「X」」，正文「彻底删除「X」将同时删除 N 条路线、M 个节点，此操作不可撤销。」，确认按钮文案「彻底删除」。
- 归档数为 0 时显示空状态。

### 5.4 Esc 优先级

新增一档 `ESC_PRIORITY.page = 25`，完整档位为：

```
menu 40 > dialog 30 > page 25 > form 20 > drawer 10
```

归档页内点「彻底删除」弹确认框时，Esc 先关确认框（dialog 30）而非整个归档页（page 25）。

### 5.5 焦点管理

打开时焦点移入归档页标题（`tabIndex={-1}`），关闭时回到打开它的齿轮按钮。参照 `App.tsx` 中 `NodeDrawer` 的 `lastTriggerRef` 模式。

### 5.6 主区空状态

全部工程都被归档时，`state.projects.length === 0` 会命中「还没有工程」空状态，文案不准。`renderContent()` 分两种：

| 条件 | 空状态 |
| --- | --- |
| 无活动工程且无归档工程 | 保持现状「还没有工程」 |
| 无活动工程但有归档工程 | 「没有进行中的工程」/「全部 N 个工程已归档，可在设置中查看。」 |

第二种情况下导入入口（`extra`）保持可用。

### 5.7 数据保留

归档工程的明细数据完整保留：

- **磁盘目录**：继续写入 `project.json`，目录同步照常进行。
- **备份导出**：归档工程出现在备份里，导入后回到归档列表。
- **明细数据**：路线、节点、代办、问题全部保留，归档页据此显示路线与节点数量。

## 6. 视觉规范

`src/styles/app.css` 新增 `.archive-page` 系列，只用既有设计令牌：

| 元素 | 规范 |
| --- | --- |
| 页面底 | `--paper-panel`，全屏覆盖 |
| 标题 | 宋体 24px `--ink-text`，与泳道区工程名同级 |
| 工程名 | 宋体 18px `--ink-text` |
| 归档时间与数量 | `--ink-faint` |
| 分隔线 | `--rule` |
| 圆角 | 统一 2px |

**不新增颜色令牌**，状态色语义不被挪作他用。

## 7. 文案

`DESIGN.md` 5.1 动词一致性表新增三行：

| 动作 | 按钮文案 | 结果提示 |
| --- | --- | --- |
| 归档工程 | 归档工程 | 已归档「X」 |
| 恢复归档工程 | 恢复 | 已恢复「X」 |
| 彻底删除归档工程 | 彻底删除 | 已彻底删除「X」 |

**命名消歧**：本项目里「恢复」已指节点回退后的**恢复链**（`需重新确认` 状态机，`src/domain/status.ts`），备份导入也叫「恢复」。归档页的「恢复」是第三个含义，需在 `docs/requirements.md` 术语表中区分「恢复归档工程」与「恢复链」。

## 8. 文档同步

| 文档 | 改动 |
| --- | --- |
| `docs/requirements.md` 3.1 | `Project` 增加 `archivedAt` 字段说明 |
| `docs/requirements.md` 5.x | 新增「归档工程与恢复」规则；5.4 说明归档与删除的区别 |
| `docs/requirements.md` 6.1.1 | 归档工程不在项目栏显示 |
| `docs/requirements.md` 6.6 | 文案与术语表消歧 |
| `docs/requirements.md` 8 | 补充验收标准 |
| `DESIGN.md` 3.2 | 项目栏补充归档说明 |
| `DESIGN.md` 4.9 | 工程菜单三项 |
| `DESIGN.md` 4.11 | 齿轮面板归档分组 |
| `DESIGN.md` 4.x | 新增归档页小节与 Esc 优先级 |
| `DESIGN.md` 5.1 | 动词一致性新增三行 |
| `DESIGN.md` 7 | 视觉验收清单 |
| `PLANS.md` | 节点 26–28 的勾选状态 |
| `PROGRESS.md` | 当前节点与验证记录 |
| `MEMORY.md` | ADR-020：`archivedAt?` 与双集合拆分 |

## 9. 测试策略

按项目 TDD 约定，先写失败测试再实现。

| 用例文件 | 覆盖内容 |
| --- | --- |
| `tests/domain/archive.test.ts`（新增） | `isArchived`、`partitionProjects`、`sortArchivedProjects` |
| `tests/ui/store.test.ts`（扩展） | 归档、恢复、彻底删除三个动作；载入时的拆分与选中；落盘 |
| `tests/data/backup.test.ts`（扩展） | 归档工程进入备份；归档时间往返；旧备份视为未归档 |
| `tests/ui/projectMenu.test.tsx`（扩展） | 菜单出现「归档工程」；归档后工程离开项目栏 |
| `tests/ui/archivePage.test.tsx`（新增） | 设置面板入口与数量；归档页列表；恢复；彻底删除确认；空状态 |
| `tests/e2e/app.spec.ts`（扩展） | 归档 → 设置看数量 → 归档页 → 恢复 → 回到项目栏 |

**端到端 helper 必须改造**：`tests/e2e/app.spec.ts` 的 `resetApp` 现在只通过界面删除活动工程，归档后的工程会残留并污染后续用例，需补「清空归档」步骤。

## 10. 交付方式

功能开发直接在 `main` 上按工作节点提交：

1. `新增工程归档设计文档`（本文档）
2. `实现工程归档规则与存储`
3. `实现归档入口与归档管理页`
4. `补齐工程归档端到端验收并同步文档`

每个节点内部严格走 TDD：RED → GREEN → REFACTOR。完成后运行相关测试、类型检查与构建。
