/**
 * 主题在界面中的应用。
 *
 * 只负责把主题标识写到根元素并同步浏览器主题色，
 * 主题元数据与偏好解析见 `src/domain/theme.ts`。
 */

import type { ThemeId } from '@/domain/theme'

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
