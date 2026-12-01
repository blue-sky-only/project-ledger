# 工程列表拖拽排序 · 设计文档

- 日期：2026-12-01
- 分支：`feat/project-rail-reorder`
- 状态：已确认

## 1. 背景与目标

左侧项目栏顶部的「工程」列表目前按工程创建顺序固定展示，用户无法调整顺序。实际使用中，工程往往按业务优先级、季节批次或关注度排列，需要手动排列。

本次目标：让左侧栏工程列表支持拖动手势调整顺序，并提供等价的键盘可达路径；顺序写入本机数据，刷新、重启、备份导入导出后保持。

明确不做：

- 不给工程之间的相对顺序引入业务含义（不影响任何节点状态与推进规则）。
- 不实现跨工程的拖拽移动，也不支持把工程拖进其他工程。
- 不改动泳道区路线排序与节点链排序的既有行为。

## 2. 数据模型与持久化

### 2.1 类型变更

`Project` 增加顺序字段，与 `Track`、`Node` 同构：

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
}
```

### 2.2 数据库迁移

Dexie 版本从 2 升到 3：

- `projects` 索引改为 `id, name, order, updatedAt`。
- 升级钩子按 `createdAt` 升序为旧记录回填 `order`。升级前列表顺序实为随机主键顺序，升级后按创建时间排列。
- 回填结果必须是 `0..n-1` 的稠密排列，不得出现重复或空洞。

### 2.3 备份与导入

- 备份文件中的 `project` 字段自然携带 `order`，导出内容结构不变。
- 导入（全量备份、单工程 JSON、项目目录导入）完成后，按导入顺序重建工程 `order` 为 `0..n-1`，避免与既有数据撞号导致顺序错乱。

### 2.4 顺序的一致性缺口

工程引入 `order` 后，以下既有行为必须同步补齐，否则 `order` 会失去不变式：

| 场景 | 规则 |
| --- | --- |
| 新建工程 | 追加到末尾，`order` 等于新增前的工程数量 |
| 删除工程 | 剩余工程 `order` 重排为 `0..n-1`，发生变化的工程全部落盘 |
| 应用启动 | `store.load()` 读回的工程数组按 `order` 升序，界面直接按此顺序渲染 |
| 导入完成 | 按导入顺序重建 `order` |

## 3. 领域层

新增 `src/domain/projectOrder.ts`，只含纯函数，不依赖 React 与 IndexedDB：

| 函数 | 职责 |
| --- | --- |
| `sortProjects(projects)` | 按 `order` 升序返回排序后的副本，不修改入参 |
| `reindexProjects(projects)` | 把 `order` 重排为稠密 `0..n-1` |
| `moveProjectOrder(projects, projectId, targetIndex)` | 把指定工程移到目标下标并重排，返回新数组 |

命名说明：领域函数名为 `moveProjectOrder`，`LedgerStore` 上的动作名为 `moveProject`，两者不重名，导入时不需额外别名。

行为约定：

- `moveProjectOrder` 的 `targetIndex` 越界、目标工程不存在时返回原数组副本，不抛异常。
- `moveProjectOrder` 移动到原位时保持原顺序，不产生无意义的写盘。
- 所有函数返回新对象，不就地修改传入的工程对象。

## 4. 状态层

`LedgerStore` 增加两个动作，写入路径与既有 `moveNode` 一致：先更新内存快照，再排队 `putProject` 落盘。

| 动作 | 用途 | 行为 |
| --- | --- | --- |
| `moveProject(projectId, targetIndex)` | 拖拽落点提交 | 调用领域函数重排，更新状态，把顺序发生变化的工程逐个落盘 |
| `shiftProject(projectId, offset)` | 键盘 ↑/↓ | 内部换算为 `moveProject(projectId, index ± 1)`，与拖拽共用同一条业务规则 |

工程不存在时返回 `{ ok: false, error: '工程不存在' }`。

## 5. 交互设计

### 5.1 拖动手柄

`ProjectRail` 的每个工程项新增 `⠿` 手柄按钮，位置在 `⋯` 左侧：

```html
<button class="project-rail__handle" aria-label="拖动 {工程名}">⠿</button>
```

- 显示策略与 `⋯` 一致：悬停工程项或聚焦手柄时显示，触屏设备常显。
- 手柄是真实 `button`，可 Tab 聚焦，聚焦时有 2px `--ink` 的 `:focus-visible` 外轮廓。

### 5.2 拖拽手势

拖拽逻辑抽到 `src/ui/useProjectDrag.ts`，使用 Pointer Events 自实现，不引入第三方拖拽库。

| 阶段 | 行为 |
| --- | --- |
| `pointerdown` 落在手柄上 | `setPointerCapture`，记录拖拽项与起始下标，标记拖拽中 |
| `pointermove` | 用指针 Y 坐标与列表各项实测位置比对，算出目标下标；拖起项半透明抬升，其余工程实时让位预览 |
| `pointerup` | 提交 `store.moveProject(projectId, targetIndex)` |
| `pointercancel` / `Esc` | 放弃本次拖拽，顺序还原，不写盘 |
| 拖拽期间 | `user-select: none`、`cursor: grabbing`；手柄设 `touch-action: none`，避免触屏滚动干扰 |

拖拽反馈只用既有设计令牌（`--ink-faint`、`--ink`），不引入新色值。让位预览由列表顺序的临时预览实现，不额外绘制落点指示线。

### 5.3 键盘路径

Pointer 手势对键盘与读屏用户不可用，因此提供等价路径：

- 手柄聚焦后按 `↑` / `↓` 移动工程，调用 `store.shiftProject`。
- 位于首位时 `↑` 无效，位于末位时 `↓` 无效；此时不移动，并通过 `aria-live` 说明已在边界。
- 移动后通过 `aria-live="polite"` 播报「已将「工程名」移动到第 N 位，共 M 个工程」。

### 5.4 窄屏行为

窄屏（< 900px）工程列表收起为顶部下拉选择，没有拖拽入口。顺序仍写入数据，宽屏恢复时保持；窄屏用户通过已有入口管理工程，无需排序。

## 6. 视觉与文档同步

| 文档 | 改动 |
| --- | --- |
| `DESIGN.md` 3.2 | 项目栏补充「拖动手柄」规范行 |
| `DESIGN.md` 4.x | 新增「调整工程顺序」交互流程小节 |
| `DESIGN.md` 6.1 | 键盘表补充 ↑/↓ 移动工程 |
| `docs/requirements.md` 3.1 | `Project` 增加 `order` 字段说明 |
| `docs/requirements.md` 5.8 | 新增「调整工程顺序」规则 |
| `docs/requirements.md` 6.1.1 | 项目栏行为补充拖拽与键盘排序 |
| `docs/requirements.md` 8 | 补充验收标准 |
| `PLANS.md` | 拆分工作节点、测试用例与提交信息 |
| `PROGRESS.md` | 记录节点完成情况 |
| `MEMORY.md` | 记录「工程排序由 Project.order 承载」这一架构决策 |

动效约束：拖拽反馈只有「拖起项抬升」与「其余工程让位」两处，均由用户操作触发，符合 `DESIGN.md` 6.3；`prefers-reduced-motion: reduce` 时取消过渡。

## 7. 测试策略

按项目 TDD 约定，先写失败测试再实现。

| 用例文件 | 覆盖内容 |
| --- | --- |
| `tests/domain/projectOrder.test.ts` | 排序、重排、移动、越界、目标不存在、移动到原位 |
| `tests/data/projectOrderMigration.test.ts` | v1 旧库升 v3 后 `order` 按 `createdAt` 回填且稠密 |
| `tests/ui/store.test.ts`（扩展） | `moveProject`、`shiftProject`、新建落末尾、删除后重排落盘、导入后重建 |
| `tests/ui/projectRail.test.tsx`（扩展） | 手柄存在与无障碍名、↑/↓ 移动、边界不移动、`aria-live` 播报 |
| `tests/ui/projectDrag.test.tsx`（新增） | 拖拽手势的目标下标计算与落盘 |
| `tests/e2e/app.spec.ts`（扩展） | 真实浏览器拖拽工程，刷新后顺序保持 |

拖拽用例依赖 PointerEvent，jsdom 无原生实现，因此在 `vitest.setup.ts` 中补一个 `PointerEvent` 垫片。

## 8. 交付方式

- 分支：`feat/project-rail-reorder`，从 `main` 切出。
- 提交按可独立验收的工作节点拆分：

  1. `为工程增加顺序字段与数据迁移`
  2. `实现工程排序领域规则与状态动作`
  3. `实现工程列表拖拽与键盘排序`
  4. `补齐工程排序端到端验收`
  5. `同步工程排序相关需求与设计文档`

- 每个节点先写失败测试再实现，完成后运行相关测试、类型检查与构建。
- 全部验证通过后以 `--no-ff` 合并回 `main`，保留分支痕迹。
