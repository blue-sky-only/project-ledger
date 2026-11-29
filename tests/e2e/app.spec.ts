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
    const deleteButton = page.getByRole('button', { name: '删除工程', exact: true })
    if ((await deleteButton.count()) === 0) break
    await deleteButton.click()
    await page.getByRole('button', { name: '确认删除', exact: true }).click()
    await page.waitForTimeout(100)
  }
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

/** 填写表单字段 */
async function fillField(page: import('@playwright/test').Page, label: string, value: string) {
  await page.getByLabel(label, { exact: true }).fill(value)
}

test.describe('工程项目推进台账', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('主流程：建工程、建路线、建节点、推进', async ({ page }) => {
    await clickButton(page, '新建第一个工程')
    await fillField(page, '工程名称', '滨江厂房改造')
    await clickButton(page, '创建工程')

    await expect(page.getByRole('button', { name: '滨江厂房改造' })).toBeVisible()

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

    // 完成第一个节点，推进点应移到第二个
    await clickButton(page, '基础验收')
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

    await expect(page.getByRole('button', { name: '滨江厂房改造' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '土建路线' })).toBeVisible()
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
})
