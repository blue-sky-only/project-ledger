import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  SYSTEM_DARK_THEME,
  SYSTEM_LIGHT_THEME,
  THEMES,
  THEME_IDS,
  resolveTheme,
  type ThemeId,
} from '@/domain/theme'
import { applyTheme } from '@/ui/theme'

/** 每套主题必须定义的完整颜色令牌清单 */
const COLOR_TOKENS = [
  '--paper',
  '--paper-grid',
  '--paper-panel',
  '--paper-rail',
  '--rail-active',
  '--paper-sunken',
  '--rule',
  '--rule-soft',
  '--rule-faint',
  '--ink',
  '--ink-strong',
  '--ink-text',
  '--ink-muted',
  '--ink-faint',
  '--ink-ghost',
  '--done',
  '--done-bg',
  '--active',
  '--active-bg',
  '--recheck',
  '--recheck-bg',
  '--recheck-strong',
  '--pending',
  '--pending-bg',
  '--progress-track',
  '--active-glow',
  '--shadow-color',
  '--overlay-color',
]

/** 读取主题样式表并按主题 id 归集令牌 */
function parseThemes(): Map<string, Record<string, string>> {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/themes.css'), 'utf8')
  const result = new Map<string, Record<string, string>>()
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g
  let rule: RegExpExecArray | null
  while ((rule = rulePattern.exec(css)) !== null) {
    const tokens: Record<string, string> = {}
    const body = rule[2] ?? ''
    const selector = rule[1] ?? ''
    const declPattern = /(--[a-z-]+)\s*:\s*([^;]+);/g
    let decl: RegExpExecArray | null
    while ((decl = declPattern.exec(body)) !== null) {
      const name = decl[1]
      const value = decl[2]
      if (name && value) tokens[name] = value.trim()
    }
    for (const match of selector.matchAll(/\[data-theme=['"]([a-z]+)['"]\]/g)) {
      const id = match[1]
      if (!id) continue
      result.set(id, { ...(result.get(id) ?? {}), ...tokens })
    }
  }
  return result
}

/** 读取各主题声明的 color-scheme，用于校验原生控件（滚动条、日期选择器）配色 */
function parseColorSchemes(): Map<string, string> {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/themes.css'), 'utf8')
  const result = new Map<string, string>()
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g
  let rule: RegExpExecArray | null
  while ((rule = rulePattern.exec(css)) !== null) {
    const body = rule[2] ?? ''
    const selector = rule[1] ?? ''
    const match = body.match(/color-scheme\s*:\s*([^;]+);/)
    const value = match?.[1]?.trim()
    if (!value) continue
    for (const id of selector.matchAll(/\[data-theme=['"]([a-z]+)['"]\]/g)) {
      if (id[1]) result.set(id[1], value)
    }
  }
  return result
}

const themeTokens = parseThemes()
const colorSchemes = parseColorSchemes()

/** 十六进制颜色转 RGB 分量 */
function toRgb(color: string): [number, number, number] {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ]
}

/** 相对亮度，用于计算对比度 */
function luminance(color: string): number {
  const channels = toRgb(color).map((value) => {
    const v = value / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)
}

/** 两色对比度 */
function contrast(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

/** 色相角度，用于校验状态色的语义归属 */
function hue(color: string): number {
  const rgb = toRgb(color)
  const r = (rgb[0] ?? 0) / 255
  const g = (rgb[1] ?? 0) / 255
  const b = (rgb[2] ?? 0) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  if (delta === 0) return 0
  let h: number
  if (max === r) h = ((g - b) / delta) % 6
  else if (max === g) h = (b - r) / delta + 2
  else h = (r - g) / delta + 4
  return Math.round(h * 60 + 360) % 360
}

/** 取出某套主题的令牌值 */
function token(themeId: ThemeId, name: string): string {
  const value = themeTokens.get(themeId)?.[name]
  if (!value) throw new Error(`主题 ${themeId} 缺少令牌 ${name}`)
  return value
}

describe('主题令牌体系', () => {
  it('提供 6 套主题，id 唯一且名称为中文', () => {
    expect(THEMES).toHaveLength(6)
    expect(new Set(THEME_IDS).size).toBe(THEME_IDS.length)
    for (const theme of THEMES) {
      expect(theme.name).toMatch(/[一-龥]/)
      expect(theme.description).toMatch(/[一-龥]/)
    }
  })

  it('每套主题都定义了全部颜色令牌', () => {
    for (const theme of THEMES) {
      const tokens = themeTokens.get(theme.id)
      expect(tokens, `主题 ${theme.id} 缺少样式定义`).toBeDefined()
      for (const name of COLOR_TOKENS) {
        expect(tokens?.[name], `主题 ${theme.id} 缺少令牌 ${name}`).toBeTruthy()
      }
    }
  })

  it('样式表中的主题与登记表一致', () => {
    expect([...themeTokens.keys()].sort()).toEqual([...THEME_IDS].sort())
  })

  it('宣纸主题与改造前的默认配色一致', () => {
    expect(token('xuanzhi', '--paper')).toBe('#f6f2e8')
    expect(token('xuanzhi', '--ink')).toBe('#3f3a30')
    expect(token('xuanzhi', '--ink-text')).toBe('#2c2a24')
    expect(token('xuanzhi', '--recheck')).toBe('#a5443f')
  })

  it('各主题的正文与纸面对比度不低于 7:1', () => {
    for (const theme of THEMES) {
      const ratio = contrast(token(theme.id, '--ink-text'), token(theme.id, '--paper'))
      expect(ratio, `${theme.name} 的正文对比度不足`).toBeGreaterThanOrEqual(7)
    }
  })

  it('各主题的次要文字与纸面对比度不低于 4.5:1', () => {
    for (const theme of THEMES) {
      for (const name of ['--ink-muted', '--ink-faint']) {
        const ratio = contrast(token(theme.id, name), token(theme.id, '--paper'))
        expect(ratio, `${theme.name} 的 ${name} 对比度不足`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('各主题的状态色在自身底色上对比度不低于 4.5:1', () => {
    const pairs: Array<[string, string]> = [
      ['--done', '--done-bg'],
      ['--active', '--active-bg'],
      ['--recheck', '--recheck-bg'],
      ['--ink-ghost', '--paper-sunken'],
      ['--pending', '--paper-sunken'],
    ]
    for (const theme of THEMES) {
      for (const [fg, bg] of pairs) {
        const ratio = contrast(token(theme.id, fg), token(theme.id, bg))
        expect(ratio, `${theme.name} 的 ${fg} 对 ${bg} 对比度不足`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('各主题的主按钮与危险按钮文字对比度不低于 4.5:1', () => {
    const pairs: Array<[string, string]> = [
      ['--ink', '--paper-panel'],
      ['--ink-strong', '--paper-panel'],
      ['--recheck', '--paper-panel'],
      ['--recheck-strong', '--paper-panel'],
    ]
    for (const theme of THEMES) {
      for (const [fg, bg] of pairs) {
        const ratio = contrast(token(theme.id, fg), token(theme.id, bg))
        expect(ratio, `${theme.name} 的 ${fg} 对 ${bg} 对比度不足`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('各主题的状态色相保持绿、金、朱红的语义', () => {
    for (const theme of THEMES) {
      const done = hue(token(theme.id, '--done'))
      const active = hue(token(theme.id, '--active'))
      const recheck = hue(token(theme.id, '--recheck'))
      expect(done, `${theme.name} 的完成色应偏绿`).toBeGreaterThanOrEqual(80)
      expect(done, `${theme.name} 的完成色应偏绿`).toBeLessThanOrEqual(160)
      expect(active, `${theme.name} 的进行中色应偏金`).toBeGreaterThanOrEqual(25)
      expect(active, `${theme.name} 的进行中色应偏金`).toBeLessThanOrEqual(60)
      expect(
        recheck <= 20 || recheck >= 345,
        `${theme.name} 的回退色应偏朱红，实际色相 ${recheck}`,
      ).toBe(true)
    }
  })

  it('深色主题被正确标记且只有一套', () => {
    const dark = THEMES.filter((theme) => theme.dark)
    expect(dark).toHaveLength(1)
    expect(dark[0]?.id).toBe(SYSTEM_DARK_THEME)
  })

  it('各主题声明 color-scheme，使原生控件跟随主题', () => {
    for (const theme of THEMES) {
      expect(colorSchemes.get(theme.id), `${theme.name} 缺少 color-scheme 声明`).toBe(
        theme.dark ? 'dark' : 'light',
      )
    }
  })

  const REFINED_SURFACES: Record<
    ThemeId,
    { grid: string; panel: string; rail: string; active: string; sunken: string }
  > = {
    xuanzhi: {
      grid: '#e8e1d2',
      panel: '#fffdf8',
      rail: '#f0eadf',
      active: '#e9dfca',
      sunken: '#f4efe5',
    },
    zhuqing: {
      grid: '#e1e7d7',
      panel: '#fafbf5',
      rail: '#e8ede0',
      active: '#dde5d0',
      sunken: '#eaeedf',
    },
    qinghui: {
      grid: '#e1e5e9',
      panel: '#fafbfc',
      rail: '#e9edf0',
      active: '#dde3e8',
      sunken: '#eceff2',
    },
    zhuyin: {
      grid: '#ede0d2',
      panel: '#fff8f2',
      rail: '#f2e6da',
      active: '#ead7c5',
      sunken: '#f5e9dd',
    },
    ouhe: {
      grid: '#e6dee4',
      panel: '#fcf8fb',
      rail: '#eee6ec',
      active: '#e3d7e0',
      sunken: '#f0e8ee',
    },
    // 夜墨的 --paper-rail 未在简报 Step 3 中列出，按简报保持原值。
    yemo: {
      grid: '#22272e',
      panel: '#252b33',
      rail: '#20262d',
      active: '#343d47',
      sunken: '#222830',
    },
  }

  it('六套主题使用各自校准后的纸面、栏面与凹陷面', () => {
    for (const theme of THEMES) {
      const expected = REFINED_SURFACES[theme.id]
      expect(token(theme.id, '--paper-grid')).toBe(expected.grid)
      expect(token(theme.id, '--paper-panel')).toBe(expected.panel)
      expect(token(theme.id, '--paper-rail')).toBe(expected.rail)
      expect(token(theme.id, '--rail-active')).toBe(expected.active)
      expect(token(theme.id, '--paper-sunken')).toBe(expected.sunken)
      // 横格需低对比以免抢正文，同时保持可见，避免纸面与格线融为一体。
      const gridContrast = contrast(token(theme.id, '--paper'), token(theme.id, '--paper-grid'))
      expect(gridContrast, `${theme.name} 的格线对比度过高`).toBeLessThanOrEqual(1.25)
      expect(gridContrast, `${theme.name} 的格线对比度过低，横格将不可见`).toBeGreaterThanOrEqual(1.05)
    }
  })

  it('背景横格为 24px 行距且不加载图片', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/global.css'), 'utf8')
    // 扫描全部 body 规则块：既避免其他选择器中的合法 url() 造成误判，
    // 也保证新增的第二条 body 规则不会绕过「不加载图片」的约束。
    // 用后顾断言而不是消费前一个 `}`，否则相邻的两条 body 规则会漏检后一条。
    const bodyRules = [
      ...css.matchAll(/(?<=^|[;{}])\s*body\s*\{([^{}]*)\}/g),
    ].map((match) => match[1])
    expect(bodyRules.length, '未找到 body 规则块').toBeGreaterThan(0)
    for (const bodyRule of bodyRules) {
      expect(bodyRule, `body 规则中出现了图片加载：${bodyRule}`).not.toMatch(/url\(/)
    }
    const allBodyRules = bodyRules.join('\n')
    expect(allBodyRules).toMatch(/var\(--paper\) 0 24px,\s*var\(--paper-grid\) 24px 25px/)
    const backgroundImage = allBodyRules.match(/background-image\s*:\s*([^;]+);/)?.[1] ?? ''
    expect(backgroundImage).toMatch(/repeating-linear-gradient/)
  })
})

describe('主题偏好解析', () => {
  it('跟随系统时按系统外观选择浅色或深色主题', () => {
    expect(resolveTheme('system', false)).toBe(SYSTEM_LIGHT_THEME)
    expect(resolveTheme('system', true)).toBe(SYSTEM_DARK_THEME)
  })

  it('手动选择时固定为所选主题', () => {
    for (const id of THEME_IDS) {
      expect(resolveTheme(id, false)).toBe(id)
      expect(resolveTheme(id, true)).toBe(id)
    }
  })

  it('应用主题时写入根元素的 data-theme 属性', () => {
    applyTheme('zhuqing')
    expect(document.documentElement.getAttribute('data-theme')).toBe('zhuqing')

    applyTheme('yemo')
    expect(document.documentElement.getAttribute('data-theme')).toBe('yemo')
  })

  it('应用主题时同步浏览器主题色', () => {
    const meta = document.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    document.head.append(meta)
    document.documentElement.style.setProperty('--paper', '#123456')

    applyTheme('zhuyin')

    expect(meta.getAttribute('content')).toBe('#123456')

    document.documentElement.style.removeProperty('--paper')
    meta.remove()
  })
})
