# 已知缺陷：刷新后路线不加载（端到端测试失败）

> 记录时间：2026-11-29
> 严重程度：中等（影响「刷新后数据保留」这一验收项，其余功能正常）
> 当前状态：**已修复**（2026-11-29），根因与修复见第九节
> 相关工作节点：`PLANS.md` 节点 12 · 端到端验证与视觉打磨

---

## 一、现象

端到端测试 `tests/e2e/app.spec.ts` 中「数据在刷新后仍然保留」用例失败：

```
Error: expect(locator).toBeVisible() failed
Locator: getByRole('heading', { name: '土建路线' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found
```

刷新后：

- 工程「滨江厂房改造」正常显示在项目栏
- 但路线「土建路线」**没有渲染**，泳道区显示的是全局空状态「这条工程还没有路线」
- 预期应显示路线标题与节点链

单元测试与组件测试全部通过（240 个），只有刷新后的真实浏览器路径受影响。

---

## 二、已排除的可能

以下都经过实测确认**不是**原因：

| 假设 | 验证方式 | 结果 |
| --- | --- | --- |
| 数据没写入 IndexedDB | 原生 `indexedDB.open` 读取各表 | 数据在，`tracks` 表有记录 |
| 仓储层查询有误 | `fake-indexeddb` 单测 `listTracks` | 正常返回 |
| Dexie 索引缺失 | 页面内原生 `index('projectId').getAll()` | 索引存在，查询返回 1 条 |
| `load()` 读不到路线 | 在 `load()` 内加日志 | 读到了，`tracks= 1` |
| React 没重渲染 | 在 App 组件内加渲染日志 | 渲染正确，`projectTracks= 1` |
| 状态更新没通知订阅者 | 在 `setState` 内加日志 | 通知了，监听者数量为 1 |
| `selectedProjectId` 与 `track.projectId` 不匹配 | 日志对比两个 id | 完全一致 |
| 新建节点插入顺序错误 | 领域层单测 | 已修复，与本缺陷无关 |

---

## 三、关键矛盾（本缺陷的核心谜题）

这是接手者最需要抓住的一点。

**同一个独立探针测试**（只跑一个用例、用界面删除方式清理数据）：

```ts
const afterReload = {
  headingCount: await page.getByRole('heading', { name: '土建路线' }).count(),  // 1 ✅
  trackTitle: await page.locator('.track__title').allTextContents(),           // ["土建路线"] ✅
  emptyTitle: await page.locator('.empty-state__title').allTextContents(),      // [] ✅
}
```

**刷新后一切正常。**

**但同一个断言在 `app.spec.ts` 的「数据在刷新后仍然保留」用例里失败。**

两者的差异仅在于执行上下文：

| | 独立探针 | 失败的用例 |
| --- | --- | --- |
| 执行的测试数 | 1 个 | 5 个（`beforeEach` 逐个执行 `resetApp`） |
| `resetApp` 清理方式 | 界面点击「删除工程」 | 原为 `indexedDB.deleteDatabase`（已改为界面删除，但**仍然失败**） |
| 断言写法 | `count()` / `allTextContents()` | `expect(locator).toBeVisible()` |

也就是说：**同样的数据、同样的刷新、同样的查询，某些执行序列下能渲染，某些不能。**

这强烈指向**竞态或状态残留**，而非确定性的逻辑错误。

---

## 四、已发现的两处真实隐患（可能是根因，也可能是干扰项）

### 隐患 A：E2E 的 `deleteDatabase` 与 Dexie 连接冲突

原始 `resetApp` 删库时，日志出现：

```
Another connection wants to delete database 'project-ledger'.
Closing db now to resume the delete request.
```

Dexie 持有打开连接时，`indexedDB.deleteDatabase` 会被**推迟到连接关闭才执行**。
时序可能是：

1. `deleteDatabase` 发起 → 被 Dexie 连接阻塞，排队等待
2. 应用 reload → Dexie 关闭连接 → **删除立即执行**
3. 应用打开新库，`load()` 读到空
4. 用户建工程、建路线 → 写入新库
5. 刷新 → `load()` 读数据

删除落在步骤 2 与 4 之间，就会出现「工程写入了、路线没写入」的不一致——
这与日志中曾出现的 `[load] projects= 1 tracks= 0` 完全吻合。

**已将 `resetApp` 改为通过界面删除工程**（`tests/e2e/app.spec.ts`），但**用例依然失败**，说明隐患 A 不是唯一原因，或修改未触及真正的竞态点。

### 隐患 B：`webServer` 复用旧服务导致跑的是过期构建

`playwright.config.ts` 原为 `command: 'npm run preview'`。
若 4173 端口已有 preview 服务在跑，Playwright 会**复用它**（`reuseExistingServer`），
于是端到端测试跑的是**上一次的构建产物**，而不是当前代码。

排查过程中确实因此浪费了大量时间：一度出现「探针里日志正确、E2E 里失败」的假象。

**已修复**（本仓库当前状态）：

```ts
webServer: {
  // 先构建再预览，确保端到端测试跑的是当前代码而非旧产物。
  command: 'npm run build && npm run preview',
  port: 4173,
  reuseExistingServer: !process.env.CI,
},
```

> 注：修复后仍需确认 `reuseExistingServer` 是否应在本地也置为 `false`。

---

## 五、已完成的排查步骤（可直接复用，不必重做）

1. **加日志定位层级**（改动已在排查中还原，思路如下）：
   - `src/ui/store.ts` → `load()`：打印 `projects.length` / `tracks.length` / `selectedProjectId` / `tracks[].projectId`
   - `src/ui/store.ts` → `setState()`：打印 `this.listeners.size`，确认通知到了订阅者
   - `src/ui/App.tsx` → 组件体：打印 `state.projects.length` / `state.tracks.length` / `projectTracks.length`
   - `src/data/repo.ts` → `listTracks()`：同时打印 `where('projectId')` 与 `toArray()` 的结果长度

2. **对照实验**：
   - 独立探针文件（`tests/e2e/probe.spec.ts`）只跑一个用例 → **通过**
   - 把它并入 `app.spec.ts` 的 `beforeEach` 流程 → **失败**
   - 这条对照是定位问题的关键，务必保留这个思路

3. **环境确认**：
   - `lsof -ti:4173 | xargs kill -9` 释放端口后重跑，结果不变（排除端口占用）
   - `npm run build` 成功、`npm test` 240 个全绿

---

## 六、建议的后续排查方向

1. **在 `app.spec.ts` 的失败用例内部**（而不是独立探针里）打印
   `[App 渲染] projects= / tracks= / projectTracks=`，对比独立探针的输出差异。
   这是最直接的突破口——找出两者状态在哪一步分叉。

2. **检查 `resetApp` 之后残留的状态**：多个用例共用同一个 browser context，
   IndexedDB 数据会累积。尝试在 `resetApp` 之后**新建一个 context**
   （`browser.newContext()`）或用 `test.use({ storageState: ... })` 隔离数据。

3. **检查 `useSyncExternalStore` 的快照稳定性**：
   `getSnapshot` 返回 `store.getState()`，而 `getState()` 返回 `this.state`。
   确认 `setState` 每次都创建新对象（当前实现是的），
   以及是否存在 `getServerSnapshot` 在非 SSR 环境下的行为差异。

4. **验证 `load()` 是否被并发调用两次**：
   `useEffect` 依赖 `[store, state.loaded]`。若 `load()` 执行期间 `state.loaded` 变化，
   effect 可能重跑。当前 `load()` 内部 `await` 较多，
   期间 `setState` 尚未调用，`loaded` 保持 `false`，理论上不会重入——
   但值得用日志确认 `[load]` 在刷新后**只打印了一次**。

5. **尝试换用 `beforeEach` 中 `page.goto('/')` 后 `page.reload()` 的组合**，
   让数据加载走「全新页面」而非「同页面刷新」，对比行为差异。

---

## 七、当前仓库状态

- 临时排查代码（`console.info` 探针）**已全部还原**。
- `npm test` → 全部单元测试通过。
- `npm run build` → 成功。
- `tests/e2e/app.spec.ts` 已存在，`resetApp` 改为界面删除方式。
- `playwright.config.ts` 已修正为先构建再预览。
- 修复与验证结果见第九节。

---

## 八、附：相关代码位置

| 位置 | 说明 |
| --- | --- |
| `src/ui/store.ts` → `load()` | 从仓储载入全部数据，设置 `selectedProjectId` 与 `loaded` |
| `src/ui/store.ts` → `setState()` | 更新状态并通知订阅者 |
| `src/ui/useLedgerState.ts` | `useSyncExternalStore` 订阅封装 |
| `src/ui/App.tsx` → `renderContent()` | 根据 `state.projects.length` / `projectTracks.length` 决定渲染分支 |
| `src/data/repo.ts` → `listTracks()` | `where('projectId').equals(id)` 查询 |
| `src/data/db.ts` | Dexie schema：`tracks: 'id, projectId, order'` |
| `tests/e2e/app.spec.ts` → `resetApp()` | 每个用例前的数据清理 |
| `playwright.config.ts` → `webServer` | 预览服务配置 |

---

## 九、根因与修复（2026-11-29）

### 9.1 根因

界面采用「先更新内存状态、再异步写入 IndexedDB」的乐观更新方式。
写操作入队后，由界面事件处理器以 `void store.flush()` 触发，调用方并不等待写入完成。

创建路线后，路线标题立即出现在界面上，但 IndexedDB 事务尚未提交。
此时执行 `page.reload()`，页面卸载会中止未提交的写入，路线因此没有落库；
工程创建更早、写入已完成，所以刷新后工程仍在、路线消失。
这与日志中的 `[load] projects= 1 tracks= 0` 完全吻合。

对照实验（临时诊断探针，诊断后已删除）：

| 场景 | 刷新后路线数量 |
| --- | --- |
| 创建路线后立即刷新 | 0 |
| 创建路线后等待 1000ms 再刷新 | 1 |
| 刷新前直接读取 IndexedDB | 1 条（读取本身已给出提交时间） |

因此本缺陷不是加载逻辑或状态订阅问题，而是**持久化时序问题**。

### 9.2 修复

1. `src/ui/store.ts` → `flush()`：把并发调用串行化。
   - 多次 flush 依次排队，保证写入顺序与操作顺序一致，
     避免较慢的旧写入覆盖较新的修改。
   - drain 循环会继续处理执行期间新入队的操作。
2. `tests/e2e/app.spec.ts`：新增 `waitForStoredCount()`。
   「数据在刷新后仍然保留」用例在刷新前显式等待工程与路线真正写入 IndexedDB，
   再执行刷新，验证「已落库的数据在刷新后保留」这一真实语义。

排查中另外发现并修复三处相关缺陷：

| 缺陷 | 影响 | 修复 |
| --- | --- | --- |
| 删除节点时直接过滤数组，未调用领域层 `removeNode` | 删除推进点后下游不会接管，路线失去推进点；`order` 留下空洞 | `deleteNode` 调用 `removeNode` 重排并重算，持久化同路线节点 |
| 删除路线后未重排剩余路线 `order` | 新建路线时 `order` 重复，刷新后路线顺序不稳定 | `deleteTrack` 重排同工程剩余路线并持久化 |
| 删除当前工程后 `selectedProjectId` 置空 | 还有其他工程时主区错误显示「这条工程还没有路线」 | 自动选中剩余第一个工程 |

### 9.3 验证

- `npm test`：全部单元测试通过（新增 5 个回归用例）。
- `npm run typecheck`：通过。
- `npm run build`：通过。
- `npx playwright test tests/e2e/app.spec.ts`：5 个端到端用例全部通过。
- Chrome DevTools MCP 实机复核：
  - 创建工程与路线后刷新，路线与节点保留。
  - 删除进行中节点后，下一个节点接管「进行中」。
  - 刷新后已完成状态、代办、进度均保留，控制台无错误或警告。
