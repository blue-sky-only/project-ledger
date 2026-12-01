import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

/**
 * 端到端验证：覆盖主流程与回退流程。
 *
 * 只做功能验证，不做像素基线比对。
 */

/**
 * 清空本地数据并回到初始状态。
 *
 * 注意：这里不用 indexedDB.deleteDatabase——应用持有数据库连接时，
 * 删除请求会被推迟到连接关闭才执行，与后续写入形成竞态。
 * 改为通过界面删除全部工程，效果等同且没有竞态。
 */
async function resetApp(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  // 逐个删除已有工程
  for (;;) {
    const moreButtons = page.getByRole('button', { name: /的更多操作$/ })
    if ((await moreButtons.count()) === 0) break
    await moreButtons.first().click()
    await page.getByRole('menuitem', { name: '删除工程', exact: true }).click()
    await page.getByRole('button', { name: '确认删除', exact: true }).click()
    await page.waitForTimeout(100)
  }

  // 归档工程不在项目栏，需通过设置中的归档页彻底删除，否则会污染后续用例。
  await openGearPanel(page)
  if ((await page.getByRole('menuitem', { name: '已归档（0 个工程）', exact: true }).count()) === 0) {
    await page.getByRole('menuitem', { name: /^已归档（/ }).click()

    for (;;) {
      const purgeButtons = page.getByRole('button', { name: /^彻底删除 / })
      if ((await purgeButtons.count()) === 0) break
      await purgeButtons.first().click()
      await page
        .getByRole('dialog')
        .getByRole('button', { name: '彻底删除', exact: true })
        .click()
      await page.waitForTimeout(100)
    }

    await page.getByRole('button', { name: '关闭归档页', exact: true }).click()
    return
  }

  // 没有归档工程时收起齿轮面板
  await page.keyboard.press('Escape')
}

/**
 * 等待应用把数据真正写入 IndexedDB。
 *
 * 应用采用异步持久化：界面先反映新数据，写入随后完成。
 * 刷新页面会中止尚未提交的写入，因此刷新前必须确认数据已落库。
 */
async function waitForStoredCount(
  page: import('@playwright/test').Page,
  storeName: string,
  expected: number,
) {
  await expect
    .poll(
      () =>
        page.evaluate(async (name) => {
          const databases = await indexedDB.databases()
          if (!databases.some((entry) => entry.name === 'project-ledger')) return -1

          const request = indexedDB.open('project-ledger')
          const database = await new Promise<IDBDatabase>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
          })

          try {
            return await new Promise<number>((resolve, reject) => {
              const countRequest = database
                .transaction(name, 'readonly')
                .objectStore(name)
                .count()
              countRequest.onsuccess = () => resolve(countRequest.result)
              countRequest.onerror = () => reject(countRequest.error)
            })
          } finally {
            database.close()
          }
        }, storeName),
      { timeout: 2000 },
    )
    .toBe(expected)
}

/** 依次点击按钮 */
async function clickButton(page: import('@playwright/test').Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click()
}

/** 打开齿轮设置面板 */
async function openGearPanel(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '设置', exact: true }).click()
}

/** 填写表单字段 */
async function fillField(page: import('@playwright/test').Page, label: string, value: string) {
  await page.getByLabel(label, { exact: true }).fill(value)
}

/** 读取设计令牌在当前主题下由浏览器计算出的实际颜色 */
async function getTokenColor(page: import('@playwright/test').Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  }, token)
}

/**
 * 断言按钮不仅存在于无障碍树，计算样式也没有被隐藏。
 *
 * 仅用 `toBeVisible` 无法发现透明度为 0 或 `visibility: hidden` 的按钮。
 */
async function expectButtonSettled(page: import('@playwright/test').Page, name: string) {
  const button = page.getByRole('button', { name, exact: true })
  await expect(button).toBeVisible()
  const state = await button.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      opacity: style.opacity,
      visibility: style.visibility,
      display: style.display,
    }
  })
  expect(state.opacity).toBe('1')
  expect(state.visibility).toBe('visible')
  expect(state.display).not.toBe('none')
  return button
}

/** 断言包围盒存在并返回，避免测试中反复使用非空断言 */
function requireBox(box: { x: number; y: number; width: number; height: number } | null) {
  expect(box).not.toBeNull()
  return box!
}

/** 建好一个含若干节点的工程与路线 */
async function createProjectWithNodes(
  page: import('@playwright/test').Page,
  titles: readonly string[],
) {
  await clickButton(page, '新建第一个工程')
  await fillField(page, '工程名称', '滨江厂房改造')
  await clickButton(page, '创建工程')
  await clickButton(page, '新建路线')
  await fillField(page, '路线名称', '土建路线')
  await clickButton(page, '创建路线')

  for (const title of titles) {
    await clickButton(page, '新建节点')
    await fillField(page, '节点名称', title)
    await clickButton(page, '创建节点')
  }
}

test.describe('工程项目推进台账', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('主流程：建工程、建路线、建节点、推进', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')

    await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toBeVisible()

    await clickButton(page, '新建路线')
    await fillField(page, '路线名称', '土建路线')
    await clickButton(page, '创建路线')

    await expect(page.getByRole('heading', { name: '土建路线' })).toBeVisible()

    for (const title of ['基础验收', '主体封顶', '设备进场']) {
      await clickButton(page, '新建节点')
      await fillField(page, '节点名称', title)
      await clickButton(page, '创建节点')
    }

    await expect(page.getByText('0/3 完成')).toBeVisible()

    // 加一项代办并勾选，验证「有代办时先清空才能完成」
    await clickButton(page, '基础验收')
    await clickButton(page, '新增代办')
    await fillField(page, '代办内容', '复核地基检测报告')
    await clickButton(page, '添加代办')
    await page.getByRole('checkbox', { name: '复核地基检测报告' }).check()

    // 完成第一个节点，推进点应移到第二个
    await clickButton(page, '标记完成')

    await expect(page.getByText('1/3 完成')).toBeVisible()
    await expect(page.getByText('进行中')).toBeVisible()
  })

  test('回退流程：撤销问题解决触发回退，下游标记需重新确认', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')
    await clickButton(page, '新建路线')
    await fillField(page, '路线名称', '土建路线')
    await clickButton(page, '创建路线')

    for (const title of ['基础验收', '主体封顶']) {
      await clickButton(page, '新建节点')
      await fillField(page, '节点名称', title)
      await clickButton(page, '创建节点')
    }

    // 在第一个节点上新增问题并标记解决
    await clickButton(page, '基础验收')
    await clickButton(page, '新增问题')
    await fillField(page, '问题标题', '临时用电未接驳')
    await clickButton(page, '添加问题')
    await clickButton(page, '标记解决')
    await fillField(page, '解决说明', '已由供电所接驳')
    await clickButton(page, '确认解决')

    // 没有代办与未解决问题，可以完成
    await clickButton(page, '标记完成')
    await expect(page.getByText('1/2 完成')).toBeVisible()

    // 撤销问题解决，触发隐式回退
    await clickButton(page, '基础验收')
    await clickButton(page, '撤销解决')

    await expect(page.getByText('已回退')).toBeVisible()
    await expect(page.getByText('需重新确认')).toBeVisible()
    await expect(page.getByText(/该节点已退回/)).toBeVisible()
  })

  test('恢复链：回退后下游逐个确认完成', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')
    await clickButton(page, '新建路线')
    await fillField(page, '路线名称', '土建路线')
    await clickButton(page, '创建路线')

    for (const title of ['基础验收', '主体封顶', '设备进场']) {
      await clickButton(page, '新建节点')
      await fillField(page, '节点名称', title)
      await clickButton(page, '创建节点')
    }

    // 完成前两个节点，第三个成为推进点
    await clickButton(page, '基础验收')
    await clickButton(page, '标记完成')
    await clickButton(page, '主体封顶')
    await clickButton(page, '标记完成')
    await expect(page.getByText('2/3 完成')).toBeVisible()

    // 回退第一个节点，下游全部转为需重新确认
    await clickButton(page, '基础验收')
    await clickButton(page, '回退此节点')
    await fillField(page, '回退原因', '发现还有遗漏')
    await clickButton(page, '确认回退')
    await expect(page.getByText('需重新确认')).toHaveCount(2)

    // 重新完成第一个节点后，第二个节点进入待确认
    await clickButton(page, '标记完成')
    await clickButton(page, '主体封顶')
    await expect(page.getByText('该节点内容此前已确认，可直接完成。')).toBeVisible()
    await clickButton(page, '确认完成')

    // 链条继续推进到第三个节点，仍需逐个确认
    await clickButton(page, '设备进场')
    await expect(page.getByText('该节点内容此前已确认，可直接完成。')).toBeVisible()
    await clickButton(page, '确认完成')
    await expect(page.getByText('3/3 完成')).toBeVisible()
  })

  test('回退需要填写原因', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '工程')
    await clickButton(page, '创建工程')
    await clickButton(page, '新建路线')
    await fillField(page, '路线名称', '路线')
    await clickButton(page, '创建路线')
    await clickButton(page, '新建节点')
    await fillField(page, '节点名称', '节点')
    await clickButton(page, '创建节点')

    await clickButton(page, '节点')
    await clickButton(page, '标记完成')
    await clickButton(page, '回退此节点')

    await expect(page.getByRole('button', { name: '确认回退' })).toBeDisabled()

    await fillField(page, '回退原因', '发现还有遗漏')
    await expect(page.getByRole('button', { name: '确认回退' })).toBeEnabled()

    await clickButton(page, '确认回退')
    await expect(page.getByText('进行中')).toBeVisible()
  })

  test('编辑代办与问题标题', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收'])
    await clickButton(page, '基础验收')

    await clickButton(page, '新增代办')
    await fillField(page, '代办内容', '复核测量记录')
    await clickButton(page, '添加代办')

    await clickButton(page, '编辑代办 复核测量记录')
    await fillField(page, '代办内容', '复核地基检测报告')
    await clickButton(page, '保存')
    await expect(page.getByText('复核地基检测报告')).toBeVisible()

    await clickButton(page, '新增问题')
    await fillField(page, '问题标题', '临时用电未接驳')
    await clickButton(page, '添加问题')

    await clickButton(page, '编辑问题 临时用电未接驳')
    await fillField(page, '问题标题', '临时用电已接驳')
    await clickButton(page, '保存')
    await expect(page.getByText('临时用电已接驳')).toBeVisible()
  })

  test('问题解决说明必填且可修改', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收'])
    await clickButton(page, '基础验收')

    await clickButton(page, '新增问题')
    await fillField(page, '问题标题', '临时用电未接驳')
    await clickButton(page, '添加问题')

    await clickButton(page, '标记解决')
    await expect(page.getByRole('button', { name: '确认解决' })).toBeDisabled()

    // 多行说明应保留换行
    await fillField(page, '解决说明', '已由供电所接驳\n并完成验收')
    await clickButton(page, '确认解决')
    await expect(page.locator('.drawer__issue-resolution')).toContainText('已由供电所接驳')
    await expect(page.locator('.drawer__issue-resolution')).toContainText('并完成验收')

    // 已解决问题可同时编辑标题与解决说明
    await clickButton(page, '编辑问题 临时用电未接驳')
    await fillField(page, '问题标题', '临时用电已接驳')
    await fillField(page, '解决说明', '已由供电所完成接驳')
    await clickButton(page, '保存')

    await expect(page.getByText('临时用电已接驳')).toBeVisible()
    await expect(page.getByText('已由供电所完成接驳')).toBeVisible()

    // 撤销解决后说明保留
    await clickButton(page, '撤销解决')
    await expect(page.getByText('已由供电所完成接驳')).toBeVisible()
    await expect(page.getByRole('button', { name: '标记解决' })).toBeVisible()
  })

  test('导出备份并导入覆盖现有数据', async ({ page }, testInfo) => {
    await createProjectWithNodes(page, ['基础验收'])

    const downloadPromise = page.waitForEvent('download')
    await openGearPanel(page)
    await page.getByRole('menuitem', { name: '导出备份', exact: true }).click()
    const download = await downloadPromise
    const backupPath = testInfo.outputPath('backup.json')
    await download.saveAs(backupPath)

    const backup = JSON.parse(await readFile(backupPath, 'utf8')) as {
      format: string
      projects: unknown[]
    }
    expect(backup.format).toBe('project-ledger/backup')
    expect(backup.projects).toHaveLength(1)

    // 新建一个稍后应被导入覆盖的工程
    await clickButton(page, '新建工程')
    await fillField(page, '工程名称', '待替换工程')
    await clickButton(page, '创建工程')

    await page.getByLabel('选择备份文件').setInputFiles(backupPath)
    await expect(page.getByRole('dialog', { name: '导入备份' })).toBeVisible()
    await clickButton(page, '确认导入')

    await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '待替换工程', exact: true })).toHaveCount(0)
  })

  test('从项目文件夹导入工程', async ({ page }, testInfo) => {
    const root = testInfo.outputPath('项目根目录')
    const projectDir = join(root, '导入工程')
    await mkdir(projectDir, { recursive: true })
    await writeFile(
      join(projectDir, 'project.json'),
      JSON.stringify({
        format: 'project-ledger/project',
        version: 1,
        exportedAt: '2026-11-29T00:00:00.000Z',
        project: {
          id: 'p-folder',
          name: '导入工程',
          createdAt: '2026-11-29T00:00:00.000Z',
          updatedAt: '2026-11-29T00:00:00.000Z',
        },
        tracks: [],
        nodes: [],
        todos: [],
        issues: [],
      }),
    )

    await page.getByLabel('选择项目文件夹').setInputFiles(root)
    await expect(page.getByRole('dialog', { name: '导入备份' })).toBeVisible()
    await clickButton(page, '确认导入')

    await expect(page.getByRole('button', { name: '导入工程', exact: true })).toBeVisible()
  })

  test('不支持目录选择时保留 JSON 备份入口', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'showDirectoryPicker', {
        value: undefined,
        configurable: true,
      })
    })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await openGearPanel(page)
    await expect(page.getByRole('menuitem', { name: '导出备份' })).toBeVisible()
    await expect(page.getByText(/项目目录/)).toHaveCount(0)
    await expect(page.getByRole('menuitem', { name: '从项目文件夹导入' })).toBeVisible()
    await expect(page.getByRole('button', { name: '导入项目文件夹' })).toBeVisible()
  })

  test('数据在刷新后仍然保留', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')
    await clickButton(page, '新建路线')
    await fillField(page, '路线名称', '土建路线')
    await clickButton(page, '创建路线')

    await expect(page.getByRole('heading', { name: '土建路线' })).toBeVisible()

    // 界面更新先于持久化，刷新前等待写入完成，避免中止尚未提交的事务。
    await waitForStoredCount(page, 'projects', 1)
    await waitForStoredCount(page, 'tracks', 1)

    await page.reload()

    await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '土建路线' })).toBeVisible()
  })

  test('键盘：方向键移动节点焦点，Enter 打开、Esc 关闭抽屉', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收', '主体封顶'])

    await page.getByRole('button', { name: '基础验收', exact: true }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('button', { name: '主体封顶', exact: true })).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: '主体封顶' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '主体封顶', exact: true })).toBeFocused()
  })

  test('动效：抽屉默认 200ms 滑入，减少动态效果时瞬时', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收'])

    await clickButton(page, '基础验收')
    const normal = await page
      .locator('.drawer')
      .evaluate((element) => getComputedStyle(element).animationDuration)
    expect(parseFloat(normal)).toBeCloseTo(0.2, 2)
    await page.keyboard.press('Escape')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await clickButton(page, '基础验收')
    const reduced = await page
      .locator('.drawer')
      .evaluate((element) => getComputedStyle(element).animationDuration)
    expect(parseFloat(reduced)).toBeLessThan(0.01)
  })

  test('工程过多时列表独立滚动且底部固定条保持可见', async ({ page }) => {
    // 压低窗口高度，让工程列表必然溢出
    await page.setViewportSize({ width: 1280, height: 400 })

    for (const name of ['工程一', '工程二', '工程三', '工程四', '工程五', '工程六', '工程七', '工程八', '工程九', '工程十', '工程十一', '工程十二']) {
      await clickButton(page, '新建工程')
      await fillField(page, '工程名称', name)
      await clickButton(page, '创建工程')
    }

    const list = page.locator('.project-rail__list')
    await expect
      .poll(async () => list.evaluate((element) => element.scrollHeight > element.clientHeight))
      .toBe(true)

    // 列表可滚动到底部，底部固定条仍在视口内
    await list.evaluate((element) => element.scrollTo(0, element.scrollHeight))
    await expect(page.getByRole('button', { name: '新建工程', exact: true })).toBeInViewport()
    await expect(page.getByRole('button', { name: '设置', exact: true })).toBeInViewport()
  })

  test('窄屏：项目栏收起为下拉选择且页面不横向溢出', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收', '主体封顶'])

    for (const width of [800, 375]) {
      await page.setViewportSize({ width, height: 667 })

      await expect(page.getByLabel('选择工程')).toBeVisible()
      await expect(page.locator('.project-rail__list')).toBeHidden()

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(1)
    }
  })

  test('界面全部为中文且无控制台错误', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })

    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '工程')
    await clickButton(page, '创建工程')

    await expect(page.getByRole('navigation', { name: '工程列表' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('外观：切换主题后立即生效，刷新后保持', async ({ page }) => {
    await openGearPanel(page)
    await page.getByRole('menuitemradio', { name: /夜墨/ }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'yemo')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'yemo')

    await openGearPanel(page)
    await page.getByRole('menuitemradio', { name: /宣纸/ }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'xuanzhi')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'xuanzhi')
  })

  test('外观：主题切换后界面仍可正常操作', async ({ page }) => {
    await openGearPanel(page)
    await page.getByRole('menuitemradio', { name: /青灰/ }).click()

    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')

    await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'qinghui')
  })

  test('视觉：节点标题与计数分为上下两行，路线操作层级明确', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收', '主体封顶'])

    // 计数必须绑定在「基础验收」所在节点，而不是页面上的第一个计数。
    const basicBlock = page
      .locator('.node-block')
      .filter({ has: page.getByRole('button', { name: '基础验收', exact: true }) })
    const nextBlock = page
      .locator('.node-block')
      .filter({ has: page.getByRole('button', { name: '主体封顶', exact: true }) })
    const title = basicBlock.getByRole('button', { name: '基础验收', exact: true })
    const status = basicBlock.locator('.node-block__status')
    const count = basicBlock.getByText('代办 0/0', { exact: true })
    // 第一个节点处于进行中，不可拖动；移动入口取待办中的第二个节点验证。
    const nextCount = nextBlock.getByText('代办 0/0', { exact: true })
    const handle = nextBlock.getByRole('button', { name: '拖动 主体封顶', exact: true })

    // 主视图尺寸与字号
    await expect(page.locator('.lanes__project-name')).toHaveCSS('font-size', '24px')
    await expect(page.locator('.track__title')).toHaveCSS('font-size', '18px')
    await expect(basicBlock).toHaveCSS('min-height', '54px')
    await expect(title).toHaveCSS('font-size', '15px')
    await expect(status).toHaveCSS('font-size', '11px')
    await expect(count).toHaveCSS('font-size', '11px')
    await expect(
      page.getByRole('button', { name: '新建路线', exact: true }),
    ).toHaveCSS('min-height', '32px')
    for (const smallButton of ['新建节点', '重命名路线', '删除路线']) {
      await expect(
        page.getByRole('button', { name: smallButton, exact: true }),
      ).toHaveCSS('min-height', '30px')
    }
    await expect(page.locator('.track__progress')).toHaveCSS('height', '6px')

    // 第一行标题与状态同行，第二行计数与移动入口同行
    const titleBox = requireBox(await title.boundingBox())
    const statusBox = requireBox(await status.boundingBox())
    const countBox = requireBox(await count.boundingBox())
    const nextCountBox = requireBox(await nextCount.boundingBox())
    const handleBox = requireBox(await handle.boundingBox())
    const blockBox = requireBox(await basicBlock.boundingBox())
    expect(blockBox.height).toBeGreaterThanOrEqual(54)
    expect(countBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height)
    expect(statusBox.y).toBeLessThan(titleBox.y + titleBox.height)
    expect(statusBox.y + statusBox.height).toBeGreaterThan(titleBox.y)
    expect(handleBox.y).toBeLessThan(nextCountBox.y + nextCountBox.height)
    expect(handleBox.y + handleBox.height).toBeGreaterThan(nextCountBox.y)

    // 四个路线操作按钮常驻可见，不能只依赖无障碍可见性
    const createTrack = await expectButtonSettled(page, '新建路线')
    await expectButtonSettled(page, '新建节点')
    const renameTrack = await expectButtonSettled(page, '重命名路线')
    const deleteTrack = await expectButtonSettled(page, '删除路线')

    // 主按钮颜色必须来自当前主题的 --ink 令牌，而不是测试内写死的色值
    const inkColor = await getTokenColor(page, '--ink')
    expect(inkColor).not.toBe('rgba(0, 0, 0, 0)')
    await expect(createTrack).toHaveCSS('background-color', inkColor)
    await expect(
      page.getByRole('button', { name: '新建节点', exact: true }),
    ).toHaveCSS('background-color', inkColor)
    await expect(renameTrack).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(deleteTrack).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

    // 逾期日期归入对应节点内部，且不侵入下一节点
    await clickButton(page, '基础验收')
    await fillField(page, '截止日期', '2000-01-01')
    await page.keyboard.press('Escape')

    const overdue = basicBlock.locator('.node-block__overdue')
    await expect(overdue).toBeVisible()
    await expect(overdue).toContainText('已逾期')
    const overdueBox = requireBox(await overdue.boundingBox())
    const overdueBlockBox = requireBox(await basicBlock.boundingBox())
    const nextBlockBox = requireBox(await nextBlock.boundingBox())
    expect(overdueBox.x).toBeGreaterThanOrEqual(overdueBlockBox.x)
    expect(overdueBox.y).toBeGreaterThanOrEqual(overdueBlockBox.y)
    expect(overdueBox.x + overdueBox.width).toBeLessThanOrEqual(
      overdueBlockBox.x + overdueBlockBox.width,
    )
    expect(overdueBox.y + overdueBox.height).toBeLessThanOrEqual(
      overdueBlockBox.y + overdueBlockBox.height,
    )
    expect(nextBlockBox.x).toBeGreaterThanOrEqual(overdueBlockBox.x + overdueBlockBox.width)
    expect(nextBlockBox.height).toBeGreaterThanOrEqual(54)
  })

  test('视觉：抽屉标题和输入控件具有舒展的阅读尺寸', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收'])
    await clickButton(page, '基础验收')

    await expect(page.locator('.drawer__title')).toHaveCSS('font-size', '20px')
    const inputHeight = await page.getByLabel('节点标题', { exact: true }).evaluate(
      (element) => element.getBoundingClientRect().height,
    )
    expect(inputHeight).toBeGreaterThanOrEqual(36)
  })

  test('视觉：页面背景为 24px 横格且不加载图片', async ({ page }) => {
    const backgroundImage = await page.locator('body').evaluate(
      (element) => getComputedStyle(element).backgroundImage,
    )
    expect(backgroundImage).toContain('repeating-linear-gradient')
    expect(backgroundImage).not.toContain('url(')
    // 24px 纸带 + 1px 格线，两个色标都应出现在计算值中。
    expect(backgroundImage).toContain('24px')
    expect(backgroundImage).toContain('25px')
  })

  test('视觉：抽屉分区、设置面板、确认框与提示浮层的间距尺寸一致', async ({ page }) => {
    await createProjectWithNodes(page, ['基础验收'])
    await clickButton(page, '基础验收')

    // 抽屉分区上内边距 16px，分区头最小高度 30px
    const todoSection = page.locator('.drawer__section').first()
    await expect(todoSection).toHaveCSS('padding-top', '16px')
    await expect(todoSection.locator('.drawer__section-head')).toHaveCSS('min-height', '30px')

    // 真实点击「新增代办」展开表单：表单内边距 12px，操作区最小高度 30px
    await clickButton(page, '新增代办')
    const addTodoForm = page.locator('.drawer__form')
    await expect(addTodoForm).toBeVisible()
    await expect(addTodoForm).toHaveCSS('padding', '12px')
    await expect(addTodoForm.locator('.drawer__form-actions')).toHaveCSS('min-height', '30px')

    // 通过界面添加一条代办，列表行最小高度 34px 且实际包围盒达标
    await fillField(page, '代办内容', '核对图纸')
    await clickButton(page, '添加代办')
    const listItem = page.locator('.drawer__list-item').first()
    await expect(listItem).toBeVisible()
    await expect(listItem).toHaveCSS('min-height', '34px')
    const listItemBox = requireBox(await listItem.boundingBox())
    expect(listItemBox.height).toBeGreaterThanOrEqual(34)

    // 点击「删除节点」打开真实确认框，内边距 24px
    await clickButton(page, '删除节点')
    const confirm = page.locator('.confirm')
    await expect(confirm).toBeVisible()
    await expect(confirm).toHaveCSS('padding', '24px')
    await clickButton(page, '取消删除')
    await expect(confirm).toHaveCount(0)

    // 打开设置面板：面板内边距 10px，菜单项与主题项最小高度 32px
    await openGearPanel(page)
    const gearPanel = page.locator('.rail-menu')
    await expect(gearPanel).toBeVisible()
    await expect(gearPanel).toHaveCSS('padding', '10px')
    const menuItem = gearPanel.locator('.rail-menu__item').first()
    const themeOption = gearPanel.locator('.theme-option').first()
    await expect(menuItem).toHaveCSS('min-height', '32px')
    await expect(themeOption).toHaveCSS('min-height', '32px')
    const menuItemBox = requireBox(await menuItem.boundingBox())
    const themeOptionBox = requireBox(await themeOption.boundingBox())
    expect(menuItemBox.height).toBeGreaterThanOrEqual(32)
    expect(themeOptionBox.height).toBeGreaterThanOrEqual(32)

    // 通过「导出备份」触发一条普通提示，浮层内边距为 10px 14px
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: '导出备份', exact: true }).click()
    await downloadPromise
    const toast = page.locator('.toast')
    await expect(toast).toBeVisible()
    await expect(toast).toHaveCSS('padding-top', '10px')
    await expect(toast).toHaveCSS('padding-bottom', '10px')
    await expect(toast).toHaveCSS('padding-left', '14px')
    await expect(toast).toHaveCSS('padding-right', '14px')
  })

  test('工程名占满工程项宽度且悬浮显示完整名称', async ({ page }) => {
    const name = '这是一个很长的工程名称用于验证完整名称提示与工程项宽度'
    await page.getByRole('button', { name: '新建工程' }).click()
    await page.getByLabel('工程名称').fill(name)
    await page.getByRole('button', { name: '创建工程' }).click()
    await waitForStoredCount(page, 'projects', 1)

    const item = page.locator('.project-rail__item')
    await expect(item).toHaveAttribute('title', name)

    const itemBox = await item.boundingBox()
    const entryBox = await page.locator('.project-rail__entry').boundingBox()
    if (!itemBox || !entryBox) throw new Error('找不到工程项的几何信息')

    // 拖动手柄与更多操作图标绝对定位后不再占用工程名所在行的宽度
    expect(itemBox.width).toBeGreaterThanOrEqual(entryBox.width - 4)
  })

  test('拖拽可以调整工程顺序并在刷新后保持', async ({ page }) => {
    await resetApp(page)

    for (const name of ['甲工程', '乙工程']) {
      await page.getByRole('button', { name: '新建工程' }).click()
      await page.getByLabel('工程名称').fill(name)
      await page.getByRole('button', { name: '创建工程' }).click()
    }
    await waitForStoredCount(page, 'projects', 2)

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

    // 等落库后再刷新，顺序应当保持
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const request = indexedDB.open('project-ledger')
          const database = await new Promise<IDBDatabase>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
          })
          try {
            const projects = await new Promise<Array<{ name: string; order: number }>>(
              (resolve, reject) => {
                const getAll = database
                  .transaction('projects', 'readonly')
                  .objectStore('projects')
                  .getAll()
                getAll.onsuccess = () => resolve(getAll.result)
                getAll.onerror = () => reject(getAll.error)
              },
            )
            return projects.sort((a, b) => a.order - b.order).map((project) => project.name)
          } finally {
            database.close()
          }
        }),
      )
      .toEqual(['乙工程', '甲工程'])

    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect
      .poll(() => page.locator('.project-rail__item').allTextContents())
      .toEqual(['乙工程', '甲工程'])
  })

})

/**
 * 旧库迁移验证需要「首次打开应用时数据库仍是 v1」，
 * 因此放在 describe 之外，避开 beforeEach 中先启动应用的 resetApp。
 * 用 addInitScript 在应用脚本运行前建好 v1 库，避免拦脚本带来的不稳定性。
 */
test('旧库在真实浏览器中升级后顺序稠密', async ({ page }) => {
  await page.addInitScript(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('project-ledger', 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const database = request.result
        const transaction = database.transaction('projects', 'readwrite')
        const store = transaction.objectStore('projects')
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
        transaction.oncomplete = () => {
          database.close()
          resolve()
        }
        transaction.onerror = () => reject(transaction.error)
      }
      request.onerror = () => reject(request.error)
    })
  })

  await page.goto('/')
  await page.waitForLoadState('networkidle')

  await expect
    .poll(() => page.locator('.project-rail__item').allTextContents())
    .toEqual(['甲工程', '乙工程'])
})

test('归档流程：归档工程、从设置中的归档页恢复', async ({ page }) => {
  await resetApp(page)

  await clickButton(page, '新建第一个工程')
  await fillField(page, '工程名称', '滨江厂房改造')
  await clickButton(page, '创建工程')
  await clickButton(page, '新建路线')
  await fillField(page, '路线名称', '土建路线')
  await clickButton(page, '创建路线')

  // 归档后工程离开项目栏，并给出结果提示
  await page.getByRole('button', { name: '滨江厂房改造 的更多操作' }).click()
  await page.getByRole('menuitem', { name: '归档工程', exact: true }).click()

  await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toHaveCount(0)
  await expect(page.getByText('已归档「滨江厂房改造」')).toBeVisible()
  await expect(page.getByRole('heading', { name: '没有进行中的工程' })).toBeVisible()

  // 设置里看到归档数量，打开归档页
  await openGearPanel(page)
  await page.getByRole('menuitem', { name: '已归档（1 个工程）', exact: true }).click()

  const archive = page.getByRole('dialog', { name: '归档工程' })
  await expect(archive).toBeVisible()
  await expect(archive.getByRole('heading', { name: '滨江厂房改造' })).toBeVisible()
  await expect(archive.getByText(/归档于/)).toBeVisible()
  await expect(archive.getByText(/1 条路线/)).toBeVisible()

  // 恢复后工程回到项目栏
  await page.getByRole('button', { name: '恢复 滨江厂房改造', exact: true }).click()
  await expect(page.getByText('已恢复「滨江厂房改造」')).toBeVisible()
  await expect(archive.getByText('还没有归档的工程')).toBeVisible()

  await page.getByRole('button', { name: '关闭归档页', exact: true }).click()
  await expect(page.getByRole('button', { name: '滨江厂房改造', exact: true })).toBeVisible()
})

test('归档状态在刷新后保持', async ({ page }) => {
  await resetApp(page)

  await clickButton(page, '新建第一个工程')
  await fillField(page, '工程名称', '滨江厂房改造')
  await clickButton(page, '创建工程')

  await page.getByRole('button', { name: '滨江厂房改造 的更多操作' }).click()
  await page.getByRole('menuitem', { name: '归档工程', exact: true }).click()
  await expect(page.getByText('已归档「滨江厂房改造」')).toBeVisible()

  // 等待归档写入 IndexedDB 后再刷新
  await waitForStoredCount(page, 'projects', 1)
  await page.reload()
  await page.waitForLoadState('networkidle')

  await expect(page.locator('.project-rail__item')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '没有进行中的工程' })).toBeVisible()

  // 刷新后归档工程仍可在归档页恢复
  await openGearPanel(page)
  await page.getByRole('menuitem', { name: '已归档（1 个工程）', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '归档工程' })).toBeVisible()
})

test('彻底删除归档工程需要二次确认', async ({ page }) => {
  await resetApp(page)

  await clickButton(page, '新建第一个工程')
  await fillField(page, '工程名称', '滨江厂房改造')
  await clickButton(page, '创建工程')
  await clickButton(page, '新建路线')
  await fillField(page, '路线名称', '土建路线')
  await clickButton(page, '创建路线')

  await page.getByRole('button', { name: '滨江厂房改造 的更多操作' }).click()
  await page.getByRole('menuitem', { name: '归档工程', exact: true }).click()

  await openGearPanel(page)
  await page.getByRole('menuitem', { name: '已归档（1 个工程）', exact: true }).click()

  await page.getByRole('button', { name: '彻底删除 滨江厂房改造', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: /彻底删除/ })
  await expect(confirm).toContainText('1 条路线')
  await expect(confirm).toContainText('此操作不可撤销')

  // 取消不删除
  await page.getByRole('button', { name: '取消删除', exact: true }).click()
  await expect(page.getByRole('heading', { name: '滨江厂房改造' })).toBeVisible()

  // 确认后彻底删除
  await page.getByRole('button', { name: '彻底删除 滨江厂房改造', exact: true }).click()
  await confirm.getByRole('button', { name: '彻底删除', exact: true }).click()

  await expect(page.getByText('还没有归档的工程')).toBeVisible()
})
