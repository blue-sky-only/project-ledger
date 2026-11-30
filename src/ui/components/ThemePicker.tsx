import { THEMES, type ThemeId, type ThemePreference } from '@/domain/theme'

export interface ThemePickerProps {
  /** 当前的主题偏好 */
  preference: ThemePreference
  /** 切换主题偏好 */
  onChange: (preference: ThemePreference) => void
}

/**
 * 外观分区。
 *
 * 提供「跟随系统」与各套主题的单选，色板直接借用目标主题的
 * `data-theme` 属性渲染，因此预览到的就是切换后的真实纸色。
 */
export function ThemePicker({ preference, onChange }: ThemePickerProps) {
  return (
    <div className="theme-list" role="group" aria-label="外观">
      <p className="rail-menu__status">外观</p>

      <button
        type="button"
        role="menuitemradio"
        className="theme-option"
        aria-checked={preference === 'system'}
        onClick={() => onChange('system')}
      >
        <span className="theme-option__mark" aria-hidden="true">
          {preference === 'system' ? '✓' : ''}
        </span>
        <span className="theme-option__name">跟随系统</span>
      </button>

      {THEMES.map((theme) => (
        <button
          key={theme.id}
          type="button"
          role="menuitemradio"
          className="theme-option"
          aria-checked={preference === theme.id}
          onClick={() => onChange(theme.id as ThemeId)}
        >
          <span className="theme-option__mark" aria-hidden="true">
            {preference === theme.id ? '✓' : ''}
          </span>
          {/* 色板借用目标主题的属性，浏览器据此解析出该主题的真实纸色 */}
          <span className="theme-chip" data-theme={theme.id} aria-hidden="true">
            <span className="theme-chip__seal" />
          </span>
          <span className="theme-option__name">{theme.name}</span>
        </button>
      ))}
    </div>
  )
}
