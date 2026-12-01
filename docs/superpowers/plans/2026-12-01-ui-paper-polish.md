# 界面与背景皮肤精修实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变业务行为的前提下，精修工程台账的主视图、抽屉、表单与六套主题背景，使节点信息更易读、操作层级更清晰、纸面背景更舒展。

**Architecture:** 保留现有 React 组件边界、主题属性选择器和数据流，只在节点块内部增加纯展示容器，并通过类名区分路线操作层级。所有视觉取值继续由 CSS 与主题令牌承载，不增加依赖、持久化字段或状态源。

**Tech Stack:** React 19 + TypeScript + Vite 8；手写 CSS；Vitest + Testing Library；Playwright Chromium；Chrome 实机截图验证。

**设计依据：** [`2026-12-01-ui-paper-polish-design.md`](../specs/2026-12-01-ui-paper-polish-design.md)

## Global Constraints

- 全部回复、文档和代码注释使用简体中文；标识符保留英文，不使用表情符号。
- 所有改动留在 `feat/ui-paper-polish` 分支，每个可独立验收的任务完成后创建中文 Git 提交。
- 执行实现前先调用 `frontend-design` 与 `ui-ux-pro-max:ui-ux-pro-max`，用其校验视觉细节，但不得偏离已确认设计。
- 严格按 RED、GREEN、REFACTOR 执行：先写测试并确认因旧布局或旧配色失败，再修改生产代码；纯文档与截图步骤不添加无意义测试。
- 不修改领域模型、IndexedDB、推进／回退、备份、目录同步、主题持久化、组件对外接口和现有中文文案。
- 不引入依赖、外部图片、网络请求、卡片看板、独立纹理选项或像素基线。
- 保留六套主题及「跟随系统」，主题之间只改变颜色，不改变字体、尺寸与布局。
- 所有主题正文对比度不低于 7:1，次要文字、状态文字和按钮文字不低于 4.5:1。
- 界面变更先同步 `DESIGN.md`；完成后更新 `PLANS.md`、`PROGRESS.md` 与 README 已引用的截图。
- 必须在真实浏览器验证；Windows 不实机验证并明确记录。

---

### Task 1: 主视图层级与节点两行布局

**Files:**
- Modify: `DESIGN.md`
- Modify: `src/ui/components/NodeChain.tsx`
- Modify: `src/ui/components/TrackLanes.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/e2e/app.spec.ts`

**Interfaces:**
- Consumes: 现有 `NodeChainProps`、`TrackLanesProps`，签名保持不变。
- Produces: 节点块内部展示容器 `.node-block__content`、`.node-block__main`、`.node-block__meta`；视觉按钮修饰类 `.button--quiet`、`.button--quiet-danger`。无新增运行时数据接口。

- [ ] **Step 1: 先同步主视图设计规范**

在 `DESIGN.md` 的项目名、路线、节点和按钮规范中写入以下已确认取值，替换旧的 20px 项目名、16px 路线名、28px 节点最小高度与单行节点描述：

```markdown
- 项目名 24px，路线名 18px；路线上下内边距分别为 20px、24px。
- 节点块最小高度 54px，内部第一行为标题与状态，第二行为代办、问题计数及移动入口。
- 节点标题 15px，状态与计数 11px；逾期日期归入节点块内部，不挤压后续节点。
- 「新建路线」与「新建节点」使用主按钮；「重命名路线」「删除路线」使用安静按钮，全部常驻可见。
- 常规按钮最小高度 32px，小按钮最小高度 30px；进度条高度 6px。
```

- [ ] **Step 2: 写主视图失败测试**

在 `tests/e2e/app.spec.ts` 的最后一个 `})` 前加入：

```tsx
test('视觉：节点标题与计数分为上下两行，路线操作层级明确', async ({ page }) => {
  await createProjectWithNodes(page, ['基础验收', '主体封顶'])

  const title = page.getByRole('button', { name: '基础验收', exact: true })
  const count = page.getByText('代办 0/0', { exact: true }).first()
  const titleBox = await title.boundingBox()
  const countBox = await count.boundingBox()
  expect(titleBox).not.toBeNull()
  expect(countBox).not.toBeNull()
  expect(countBox!.y).toBeGreaterThanOrEqual(titleBox!.y + titleBox!.height)

  const primaryBackground = 'rgb(63, 58, 48)'
  await expect(page.getByRole('button', { name: '新建路线', exact: true })).toHaveCSS(
    'background-color',
    primaryBackground,
  )
  await expect(page.getByRole('button', { name: '新建节点', exact: true })).toHaveCSS(
    'background-color',
    primaryBackground,
  )
  await expect(page.getByRole('button', { name: '重命名路线', exact: true })).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  )
})
```

- [ ] **Step 3: 运行测试确认因旧布局失败**

Run: `npx playwright test tests/e2e/app.spec.ts --grep "视觉：节点标题"`
Expected: FAIL —— 计数与标题仍在同一行，且路线按钮使用相同背景。

- [ ] **Step 4: 调整节点展示结构与按钮类名**

`src/ui/components/NodeChain.tsx` 保留全部计算和回调，只把 `.node-block` 内从逾期圆点到移动手柄的部分替换为：

```tsx
<div className="node-block__content">
  <div className="node-block__main">
    {overdue ? <i className="node-block__overdue-dot" aria-hidden="true" /> : null}
    <button
      type="button"
      className="node-block__title"
      onClick={() => onSelect(node.id)}
      aria-describedby={`node-status-${node.id}`}
    >
      {node.title}
    </button>
    <span className="node-block__status" id={`node-status-${node.id}`}>
      {statusText}
    </span>
  </div>

  <div className="node-block__meta">
    <span className="node-block__counts">
      <span className="node-block__count">
        代办 {doneTodos}/{nodeTodos.length}
      </span>
      <span
        className={
          openIssues > 0 ? 'node-block__count node-block__count--open' : 'node-block__count'
        }
      >
        问题 {openIssues}
      </span>
    </span>

    {draggable ? (
      <button
        type="button"
        className="node-block__handle"
        aria-label={`拖动 ${node.title}`}
        onClick={() => onMoveRequest(node.id)}
      >
        ⠿
      </button>
    ) : null}
  </div>
</div>

{overdue ? <span className="node-block__overdue">已逾期 {lateDays} 天</span> : null}
```

删除原来位于 `.node-block` 外部的逾期日期。`src/ui/components/TrackLanes.tsx` 只修改类名：

```tsx
<button type="button" className="button button--primary" onClick={onCreateTrack}>
  新建路线
</button>
```

```tsx
<button type="button" className="button button--small button--primary" onClick={() => onCreateNode(track.id)}>
  新建节点
</button>
<button type="button" className="button button--small button--quiet" onClick={() => onRenameTrack(track.id)}>
  重命名路线
</button>
<button
  type="button"
  className="button button--small button--quiet button--quiet-danger"
  onClick={() => onDeleteTrack(track.id)}
>
  删除路线
</button>
```

- [ ] **Step 5: 实现主视图与节点样式**

在 `src/styles/app.css` 替换对应选择器，未列出的状态色、选中态和响应式规则保持不变：

```css
.project-rail {
  padding: 20px 12px 16px;
}

.project-rail__item {
  min-height: 38px;
  padding: 8px;
}

.project-rail__create,
.project-rail__gear {
  min-height: 32px;
}

.lanes {
  padding: 28px 32px;
}

.lanes__header {
  margin-bottom: 28px;
}

.lanes__project-name {
  font-size: 24px;
  line-height: 1.4;
}

.track {
  padding: 20px 0 24px;
}

.track__title {
  font-size: 18px;
}

.button {
  min-height: 32px;
}

.button--small {
  min-height: 30px;
}

.button--quiet {
  background: transparent;
  border-color: transparent;
  color: var(--ink-muted);
}

.button--quiet:hover:not(:disabled) {
  background: var(--paper-rail);
  border-color: var(--rule-soft);
  color: var(--ink-text);
}

.button--quiet-danger:hover:not(:disabled) {
  background: var(--recheck-bg);
  border-color: var(--recheck);
  color: var(--recheck);
}

.node-block {
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  min-height: 54px;
  padding: 7px 10px;
}

.node-block__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  min-width: 0;
}

.node-block__main,
.node-block__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.node-block__meta {
  justify-content: space-between;
  min-height: 16px;
}

.node-block__title {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 180px;
  font-size: 15px;
  line-height: 1.4;
}

.node-block__status {
  flex: none;
  font-size: 11px;
  line-height: 1.4;
  opacity: 1;
}

.node-block__counts {
  font-size: 11px;
  line-height: 1.4;
}

.node-block__overdue {
  padding-top: 0;
  font-size: 10px;
  line-height: 1.4;
}

.track__progress {
  height: 6px;
}
```

- [ ] **Step 6: 运行主视图测试与相关回归**

Run: `npx playwright test tests/e2e/app.spec.ts --grep "视觉：节点标题|方向键|窄屏"`
Expected: PASS —— 新布局通过，方向键与窄屏行为无回归。

Run: `npx vitest run tests/ui/lanes.test.tsx tests/ui/nodeManagement.test.tsx`
Expected: PASS

- [ ] **Step 7: 提交主视图节点**

```bash
git add DESIGN.md src/ui/components/NodeChain.tsx src/ui/components/TrackLanes.tsx src/styles/app.css tests/e2e/app.spec.ts
git commit -m "精修主视图层级与节点信息布局"
```

---

### Task 2: 抽屉、表单与浮层视觉统一

**Files:**
- Modify: `DESIGN.md`
- Modify: `src/styles/app.css`
- Test: `tests/e2e/app.spec.ts`

**Interfaces:**
- Consumes: Task 1 的按钮尺寸和状态令牌。
- Produces: 无新增组件或数据接口；保留 `NodeDrawerProps`、全部表单状态与 `Esc` 行为。

- [ ] **Step 1: 同步抽屉与表单设计规范**

将 `DESIGN.md` 抽屉标题更新为 20px，输入框最小高度更新为 36px，并写入：

```markdown
- 抽屉正文为 13–14px，头部、正文和吸底操作区分别使用 20px、20px、16px 内边距。
- 代办与问题分区标题、列表行和新增入口统一基线；展开表单使用略深纸色与 1px 边框。
- 设置面板、确认框和提示浮层沿用同一纸墨层级，不新增阴影种类。
```

- [ ] **Step 2: 写抽屉失败测试**

在 `tests/e2e/app.spec.ts` 的最后一个 `})` 前加入：

```tsx
test('视觉：抽屉标题和输入控件具有舒展的阅读尺寸', async ({ page }) => {
  await createProjectWithNodes(page, ['基础验收'])
  await clickButton(page, '基础验收')

  await expect(page.locator('.drawer__title')).toHaveCSS('font-size', '20px')
  const inputHeight = await page.getByLabel('节点标题', { exact: true }).evaluate(
    (element) => element.getBoundingClientRect().height,
  )
  expect(inputHeight).toBeGreaterThanOrEqual(36)
})
```

- [ ] **Step 3: 运行测试确认失败**

Run: `npx playwright test tests/e2e/app.spec.ts --grep "视觉：抽屉标题"`
Expected: FAIL —— 旧抽屉标题为 16px，输入框高度低于 36px。

- [ ] **Step 4: 实现抽屉、表单与浮层样式**

在 `src/styles/app.css` 替换对应选择器，保留抽屉动画、宽度、层级和响应式规则：

```css
.drawer__head {
  padding: 20px;
}

.drawer__title {
  font-size: 20px;
  line-height: 1.4;
}

.drawer__body {
  gap: 16px;
  padding: 20px;
}

.drawer__field {
  gap: 6px;
}

.drawer__input,
.name-form__input {
  min-height: 36px;
  padding: 7px 10px;
}

.drawer__foot {
  gap: 10px;
  padding: 16px 20px;
}

.drawer__section {
  padding-top: 16px;
}

.drawer__section-head {
  min-height: 30px;
  margin-bottom: 8px;
}

.drawer__section-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.drawer__list-item {
  min-height: 34px;
  padding: 7px 0;
}

.drawer__form,
.drawer__edit-form {
  gap: 6px;
  padding: 12px;
}

.drawer__form-actions,
.drawer__item-actions,
.drawer__issue-actions {
  min-height: 30px;
}

.rail-menu {
  padding: 10px;
}

.rail-menu__item,
.theme-option {
  min-height: 32px;
  padding: 7px 8px;
}

.confirm {
  padding: 24px;
}

.toast {
  padding: 10px 14px;
}
```

- [ ] **Step 5: 运行抽屉与关闭行为回归**

Run: `npx playwright test tests/e2e/app.spec.ts --grep "视觉：抽屉标题|Esc|减少动态效果"`
Expected: PASS

Run: `npx vitest run tests/ui/nodeDrawer.test.tsx tests/ui/closeEntry.test.tsx tests/ui/gearPanel.test.tsx tests/ui/themePicker.test.tsx`
Expected: PASS

- [ ] **Step 6: 提交抽屉节点**

```bash
git add DESIGN.md src/styles/app.css tests/e2e/app.spec.ts
git commit -m "统一抽屉表单与浮层视觉细节"
```

---

### Task 3: 六套主题背景与纸面层次精修

**Files:**
- Modify: `DESIGN.md`
- Modify: `src/styles/global.css`
- Modify: `src/styles/themes.css`
- Test: `tests/ui/theme.test.ts`

**Interfaces:**
- Consumes: 根元素现有 `data-theme`、28 个主题颜色令牌、`applyTheme`。
- Produces: 无新增令牌；六套主题沿用原标识，只调整既有纸面令牌值。

- [ ] **Step 1: 写主题背景失败测试**

在 `tests/ui/theme.test.ts` 的 `describe('主题令牌体系', ...)` 内加入：

```tsx
const REFINED_SURFACES: Record<ThemeId, { grid: string; panel: string; active: string }> = {
  xuanzhi: { grid: '#e8e1d2', panel: '#fffdf8', active: '#e9dfca' },
  zhuqing: { grid: '#e1e7d7', panel: '#fafbf5', active: '#dde5d0' },
  qinghui: { grid: '#e1e5e9', panel: '#fafbfc', active: '#dde3e8' },
  zhuyin: { grid: '#ede0d2', panel: '#fff8f2', active: '#ead7c5' },
  ouhe: { grid: '#e6dee4', panel: '#fcf8fb', active: '#e3d7e0' },
  yemo: { grid: '#22272e', panel: '#252b33', active: '#343d47' },
}

it('六套主题使用各自校准后的纸面与格线', () => {
  for (const theme of THEMES) {
    const expected = REFINED_SURFACES[theme.id]
    expect(token(theme.id, '--paper-grid')).toBe(expected.grid)
    expect(token(theme.id, '--paper-panel')).toBe(expected.panel)
    expect(token(theme.id, '--rail-active')).toBe(expected.active)
    expect(contrast(token(theme.id, '--paper'), token(theme.id, '--paper-grid'))).toBeLessThanOrEqual(1.25)
  }
})

it('背景横格为 24px 行距且不加载图片', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/global.css'), 'utf8')
  expect(css).toMatch(/var\(--paper\) 0 24px,\s*var\(--paper-grid\) 24px 25px/)
  expect(css).not.toMatch(/url\(/)
})
```

- [ ] **Step 2: 运行测试确认因旧主题失败**

Run: `npx vitest run tests/ui/theme.test.ts`
Expected: FAIL —— 当前格线为 15px，六套纸面令牌仍是旧值。

- [ ] **Step 3: 调整全局横格与六套纸面令牌**

`src/styles/global.css` 保留基础底色，将背景图替换为：

```css
body {
  background-color: var(--paper);
  /* 横格纸：24px 行距、1px 线的重复渐变，不加载图片 */
  background-image: repeating-linear-gradient(
    var(--paper) 0 24px,
    var(--paper-grid) 24px 25px
  );
  color: var(--ink-text);
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
```

`src/styles/themes.css` 只替换下列既有声明，其他墨色、状态色、阴影与 `color-scheme` 保持原值：

```css
/* 宣纸 */
--paper-grid: #e8e1d2;
--paper-panel: #fffdf8;
--paper-rail: #f0eadf;
--rail-active: #e9dfca;
--paper-sunken: #f4efe5;

/* 竹青 */
--paper-grid: #e1e7d7;
--paper-panel: #fafbf5;
--paper-rail: #e8ede0;
--rail-active: #dde5d0;
--paper-sunken: #eaeedf;

/* 青灰 */
--paper-grid: #e1e5e9;
--paper-panel: #fafbfc;
--paper-rail: #e9edf0;
--rail-active: #dde3e8;
--paper-sunken: #eceff2;

/* 朱印 */
--paper-grid: #ede0d2;
--paper-panel: #fff8f2;
--paper-rail: #f2e6da;
--rail-active: #ead7c5;
--paper-sunken: #f5e9dd;

/* 藕荷 */
--paper-grid: #e6dee4;
--paper-panel: #fcf8fb;
--paper-rail: #eee6ec;
--rail-active: #e3d7e0;
--paper-sunken: #f0e8ee;

/* 夜墨 */
--paper-grid: #22272e;
--paper-panel: #252b33;
--rail-active: #343d47;
--paper-sunken: #222830;
```

- [ ] **Step 4: 同步背景规范**

在 `DESIGN.md` 将 15px 横格全部改为 24px，将宣纸结构令牌表更新为 Step 3 的宣纸值，并将验收清单相关项改为：

```markdown
1. 页面底色可见横格线，线条为 1px、间距 24px，不加载图片纹理。
12. 六套主题分别校准纸面、格线、栏面与抽屉色；字体、尺寸、信息密度和状态语义保持一致。
13. 夜墨横格低亮柔和，滚动条、日期选择器等原生控件跟随深色主题。
```

- [ ] **Step 5: 运行主题与界面回归**

Run: `npx vitest run tests/ui/theme.test.ts tests/ui/themePicker.test.tsx tests/ui/gearPanel.test.tsx`
Expected: PASS —— 包括正文、次要文字、状态色和按钮对比度检查。

Run: `npx playwright test tests/e2e/app.spec.ts --grep "外观"`
Expected: PASS

- [ ] **Step 6: 提交主题节点**

```bash
git add DESIGN.md src/styles/global.css src/styles/themes.css tests/ui/theme.test.ts
git commit -m "精修六套主题背景与纸面层次"
```

---

### Task 4: 全量回归、真实浏览器验收与文档交付

**Files:**
- Modify: `PLANS.md`
- Modify: `PROGRESS.md`
- Modify: `README.md`
- Modify: `docs/screenshots/01-empty.png`
- Modify: `docs/screenshots/02-overview.png`
- Modify: `docs/screenshots/03-node-drawer.png`
- Modify: `docs/screenshots/04-gear-panel.png`
- Modify: `docs/screenshots/05-project-menu.png`
- Modify: `docs/screenshots/06-narrow.png`
- Modify: `docs/screenshots/07-theme-picker.png`
- Modify: `docs/screenshots/08-theme-dark.png`

**Interfaces:**
- Consumes: Task 1–3 完成的界面与主题。
- Produces: 可复核的浏览器验收记录、更新后的 README 截图和已完成工作节点；无代码接口。

- [ ] **Step 1: 运行全量静态与自动化检查**

Run: `npm run typecheck`
Expected: PASS，无 TypeScript 错误。

Run: `npm test`
Expected: PASS，全部 Vitest 用例通过。

Run: `npm run build`
Expected: PASS，类型检查与 Vite 生产构建成功。

Run: `npm run test:e2e`
Expected: PASS，全部 Chromium 端到端用例通过，无控制台错误。

- [ ] **Step 2: 启动真实页面并检查六套主题**

Run: `npm run dev -- --host 127.0.0.1`
Expected: Vite 输出本地访问地址。

使用 Chrome 打开该地址，通过界面创建含三条路线、四种节点状态、代办、问题与逾期日期的验收数据。依次在设置面板选择宣纸、竹青、青灰、朱印、藕荷、夜墨，逐套确认：

```text
纸面与 24px 横格协调，栏面和抽屉层次清楚；
四种节点状态与回退进度条语义不变；
节点标题、状态、计数、逾期日期不重叠；
设置色板与实际主题一致，切换后操作仍可用。
```

- [ ] **Step 3: 检查关键页面、尺寸和可访问性**

在 Chrome 逐一执行并记录实际结果：

```text
1440×900：主视图、节点抽屉、展开的新增代办表单、设置面板无截断。
1280×800：路线操作与节点链无重叠，抽屉吸底操作可见。
800×667、375×667：工程下拉与更多操作可用，页面无异常横向溢出。
键盘：方向键移动节点焦点，Enter 打开抽屉，Esc 按层级关闭。
减少动态效果：抽屉无位移动画；页面没有新增背景动效。
```

若发现破版，回到对应 Task 的测试先补充能复现的浏览器断言，修复后重新执行 Task 4 Step 1。

- [ ] **Step 4: 更新八张既有 README 截图**

保持文件名与 README 引用不变，在相同页面和相近数据下重新截取：

```text
01-empty.png：无工程空状态
02-overview.png：浅色主视图
03-node-drawer.png：节点抽屉
04-gear-panel.png：设置面板
05-project-menu.png：工程菜单
06-narrow.png：窄屏布局
07-theme-picker.png：外观主题选项
08-theme-dark.png：夜墨主视图
```

不得把测试失败、浏览器调试面板或个人目录信息截入图片。

- [ ] **Step 5: 更新任务与进度文档**

在 `PLANS.md` 添加并勾选「节点 23 · 界面与背景皮肤精修」，内容使用：

```markdown
### 节点 23 · 界面与背景皮肤精修

- [x] 主视图层级、节点两行信息与路线操作精修
- [x] 抽屉、表单与浮层视觉统一
- [x] 六套主题 24px 横格与纸面层次精修
- [x] 全量测试、真实浏览器、多尺寸与键盘验证
- [x] 更新 DESIGN.md、PROGRESS.md 与 README 截图

**验收**：业务行为不变；六套主题对比度与状态语义通过自动测试；macOS Chromium 实机检查通过；Windows 未实机验证。
```

在 `PROGRESS.md` 将当前阶段更新为「节点 23 完成」，已完成节点更新为「节点 1–23」，在节点表新增第 23 行并填写 `git log --oneline main..HEAD` 中本任务的真实提交号；追加验证记录，逐项写明 Step 1–4 的真实结果和「Windows 未执行：MVP 首发 macOS」。不得写未执行的检查。

- [ ] **Step 6: 最终检查并提交交付节点**

Run: `git diff --check && git status --short`
Expected: 无空白错误；仅包含本任务的文档与截图改动。

```bash
git add PLANS.md PROGRESS.md README.md docs/screenshots/01-empty.png docs/screenshots/02-overview.png docs/screenshots/03-node-drawer.png docs/screenshots/04-gear-panel.png docs/screenshots/05-project-menu.png docs/screenshots/06-narrow.png docs/screenshots/07-theme-picker.png docs/screenshots/08-theme-dark.png
git commit -m "完成界面精修验收并更新文档截图"
```

Run: `git status --short --branch`
Expected: `## feat/ui-paper-polish`，工作区干净。

交付说明：`README.md` 的测试计数（405 项单元与组件测试、20 项端到端测试）与端到端覆盖描述由本节点 Step 1 和 Step 3 的实际回归结果得出，属于节点 23 的回归产物，而非既有内容的顺手更新；因此本节点 Files 与最终 `git add` 清单均包含 `README.md`。原计划遗漏该文件与本步骤的实际提交范围不一致，现已修正。
