/**
 * 主题定义与切换。
 *
 * 颜色令牌的唯一真源是 `src/styles/themes.css`，本模块只登记主题元数据、
 * 解析用户偏好并把结果应用到根元素上，不复制任何色值。
 */

/** 主题标识 */
export type ThemeId = 'xuanzhi' | 'zhuqing' | 'qinghui' | 'zhuyin' | 'ouhe' | 'yemo'

/** 主题偏好：跟随系统或锁定到某套主题 */
export type ThemePreference = 'system' | ThemeId

/** 主题元数据 */
export interface ThemeDefinition {
  /** 主题标识 */
  id: ThemeId
  /** 主题中文名 */
  name: string
  /** 一句话说明 */
  description: string
  /** 是否为深色主题 */
  dark: boolean
}

/** 全部主题的登记表 */
export const THEMES: ThemeDefinition[] = [
  {
    id: 'xuanzhi',
    name: '宣纸',
    description: '暖米白纸面，首版默认配色',
    dark: false,
  },
  {
    id: 'zhuqing',
    name: '竹青',
    description: '青瓷绿调，长时间阅读更放松',
    dark: false,
  },
  {
    id: 'qinghui',
    name: '青灰',
    description: '冷灰蓝调，近似蓝黑复写纸',
    dark: false,
  },
  {
    id: 'zhuyin',
    name: '朱印',
    description: '暖赭红调，印章色更浓',
    dark: false,
  },
  {
    id: 'ouhe',
    name: '藕荷',
    description: '灰紫调，宣纸泛藕色',
    dark: false,
  },
  {
    id: 'yemo',
    name: '夜墨',
    description: '深色纸面，暗光环境使用',
    dark: true,
  },
]

/** 全部主题标识 */
export const THEME_IDS: ThemeId[] = THEMES.map((theme) => theme.id)

/** 系统为浅色时使用的主题 */
export const SYSTEM_LIGHT_THEME: ThemeId = 'xuanzhi'

/** 系统为深色时使用的主题 */
export const SYSTEM_DARK_THEME: ThemeId = 'yemo'

/** 判断偏好值是否为合法的主题标识 */
export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as string[]).includes(value)
}

/**
 * 把用户偏好解析为实际生效的主题。
 *
 * 跟随系统时按系统外观在浅色与深色主题之间选择；手动选择时固定不变。
 */
export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ThemeId {
  if (preference === 'system') {
    return prefersDark ? SYSTEM_DARK_THEME : SYSTEM_LIGHT_THEME
  }
  return preference
}

/**
 * 应用主题到根元素。
 *
 * 同时同步 `meta[name="theme-color"]`，让浏览器地址栏跟随纸色变化；
 * 取值来自样式表的计算样式，不在此处复制色值。
 */
export function applyTheme(id: ThemeId): void {
  const root = document.documentElement
  root.setAttribute('data-theme', id)

  const meta = document.querySelector('meta[name="theme-color"]')
  if (!meta) return

  const paper = getComputedStyle(root).getPropertyValue('--paper').trim()
  if (paper) meta.setAttribute('content', paper)
}
