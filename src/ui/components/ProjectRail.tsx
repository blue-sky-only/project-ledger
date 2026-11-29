import type { Project } from '@/domain/types'

export interface ProjectRailProps {
  projects: readonly Project[]
  selectedProjectId: string | null
  onSelect: (projectId: string) => void
  onCreate: () => void
  onRename: (projectId: string) => void
  onDelete: (projectId: string) => void
  /** 导出全量备份文件 */
  onExportBackup: () => void
  /** 导入备份文件 */
  onImportBackup: (file: File) => void
  /** 数据操作的结果或错误提示 */
  dataMessage?: string | null
  /** 浏览器是否支持项目目录 */
  directorySupported: boolean
  /** 当前绑定的项目根目录名 */
  directoryName: string | null
  /** 项目目录的授权状态 */
  directoryPermission: PermissionState | 'unknown'
  onSelectDirectory: () => void
  onReauthorizeDirectory: () => void
  onImportDirectory: () => void
}

/**
 * 左侧项目栏。
 *
 * 列出全部工程，当前工程高亮并以左侧竖条标识。
 */
export function ProjectRail({
  projects,
  selectedProjectId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onExportBackup,
  onImportBackup,
  dataMessage,
  directorySupported,
  directoryName,
  directoryPermission,
  onSelectDirectory,
  onReauthorizeDirectory,
  onImportDirectory,
}: ProjectRailProps) {
  const selected = projects.find((p) => p.id === selectedProjectId)

  return (
    <nav className="project-rail" aria-label="工程列表">
      <h2 className="project-rail__title">工程</h2>

      {/* 窄屏下项目栏收起，用下拉框切换工程 */}
      <select
        className="project-rail__select"
        aria-label="选择工程"
        value={selectedProjectId ?? ''}
        onChange={(event) => {
          if (event.target.value) onSelect(event.target.value)
        }}
      >
        {projects.length === 0 ? <option value="">选择工程</option> : null}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <ul className="project-rail__list">
        {projects.map((project) => (
          <li key={project.id}>
            <button
              type="button"
              className={
                project.id === selectedProjectId
                  ? 'project-rail__item project-rail__item--active'
                  : 'project-rail__item'
              }
              aria-current={project.id === selectedProjectId ? 'true' : undefined}
              onClick={() => onSelect(project.id)}
            >
              {project.name}
            </button>
          </li>
        ))}
      </ul>

      {selected ? (
        <div className="project-rail__actions">
          <button
            type="button"
            className="button button--small"
            onClick={() => onRename(selected.id)}
          >
            重命名工程
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => onDelete(selected.id)}
          >
            删除工程
          </button>
        </div>
      ) : null}

      <button type="button" className="project-rail__create" onClick={onCreate}>
        新建工程
      </button>

      <div className="project-rail__data">
        {directorySupported ? (
          <div className="project-rail__directory">
            <p className="project-rail__directory-label">
              项目目录：{directoryName ?? '未设置'}
            </p>
            <button type="button" className="project-rail__create" onClick={onSelectDirectory}>
              {directoryName ? '更换项目目录' : '选择项目目录'}
            </button>
            {directoryName && directoryPermission !== 'granted' ? (
              <button
                type="button"
                className="project-rail__create"
                onClick={onReauthorizeDirectory}
              >
                重新授权项目目录
              </button>
            ) : null}
            <button type="button" className="project-rail__create" onClick={onImportDirectory}>
              从项目目录导入
            </button>
          </div>
        ) : null}

        <button type="button" className="project-rail__create" onClick={onExportBackup}>
          导出备份
        </button>
        <label className="project-rail__create project-rail__file-label">
          导入备份
          <input
            className="project-rail__file"
            type="file"
            accept=".json,application/json"
            aria-label="选择备份文件"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onImportBackup(file)
              event.target.value = ''
            }}
          />
        </label>
        {dataMessage ? (
          <p className="project-rail__message" role="status">
            {dataMessage}
          </p>
        ) : null}
      </div>
    </nav>
  )
}
