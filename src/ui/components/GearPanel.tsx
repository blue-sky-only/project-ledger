import type { ThemePreference } from '@/domain/theme'
import { ThemePicker } from './ThemePicker'

export interface GearPanelProps {
  /** 当前的主题偏好 */
  themePreference: ThemePreference
  /** 切换主题偏好 */
  onChangeTheme: (preference: ThemePreference) => void
  /** 浏览器是否支持项目目录 */
  directorySupported: boolean
  /** 当前绑定的项目根目录名 */
  directoryName: string | null
  /** 项目目录的授权状态 */
  directoryPermission: PermissionState | 'unknown'
  /** 选择或更换项目目录 */
  onSelectDirectory: () => void
  /** 重新授权项目目录 */
  onReauthorizeDirectory: () => void
  /** 从项目目录导入 */
  onImportDirectory: () => void
  /** 从项目文件夹导入（不支持目录 API 时） */
  onRequestFolderImport: () => void
  /** 已归档工程数量 */
  archivedCount: number
  /** 打开归档管理页 */
  onOpenArchive: () => void
  /** 导出全量备份 */
  onExportBackup: () => void
  /** 触发选择备份文件 */
  onRequestImportBackup: () => void
}

/**
 * 齿轮浮层面板。
 *
 * 承载外观与数据目录相关的低频操作：主题切换、项目目录的绑定与导入、备份的导出与导入。
 * 面板不设关闭按钮，由齿轮按钮或点击外部关闭。
 */
export function GearPanel({
  themePreference,
  onChangeTheme,
  directorySupported,
  directoryName,
  directoryPermission,
  onSelectDirectory,
  onReauthorizeDirectory,
  onImportDirectory,
  onRequestFolderImport,
  archivedCount,
  onOpenArchive,
  onExportBackup,
  onRequestImportBackup,
}: GearPanelProps) {
  return (
    <>
      <ThemePicker preference={themePreference} onChange={onChangeTheme} />

      <div className="rail-menu__separator" role="none" />

      <p className="rail-menu__status">
        {directorySupported
          ? `项目目录：${directoryName || '未设置'}`
          : '当前浏览器不支持目录自动同步'}
      </p>
      <div className="rail-menu__separator" role="none" />

      {directorySupported ? (
        <>
          <button
            type="button"
            role="menuitem"
            className="rail-menu__item"
            onClick={onSelectDirectory}
          >
            {directoryName ? '更换项目目录' : '选择项目目录'}
          </button>
          {directoryName && directoryPermission !== 'granted' ? (
            <button
              type="button"
              role="menuitem"
              className="rail-menu__item"
              onClick={onReauthorizeDirectory}
            >
              重新授权项目目录
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className="rail-menu__item"
            onClick={onImportDirectory}
          >
            从项目目录导入
          </button>
        </>
      ) : (
        <button
          type="button"
          role="menuitem"
          className="rail-menu__item"
          onClick={onRequestFolderImport}
        >
          从项目文件夹导入
        </button>
      )}

      <div className="rail-menu__separator" role="none" />

      <button type="button" role="menuitem" className="rail-menu__item" onClick={onOpenArchive}>
        已归档（{archivedCount} 个工程）
      </button>

      <div className="rail-menu__separator" role="none" />

      <button type="button" role="menuitem" className="rail-menu__item" onClick={onExportBackup}>
        导出备份
      </button>
      <button
        type="button"
        role="menuitem"
        className="rail-menu__item"
        onClick={onRequestImportBackup}
      >
        导入备份
      </button>
    </>
  )
}
