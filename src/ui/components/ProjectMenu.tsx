export interface ProjectMenuProps {
  /** 菜单对应的工程名，显示在菜单顶部 */
  projectName: string
  /** 重命名此工程 */
  onRename: () => void
  /** 归档此工程 */
  onArchive: () => void
  /** 删除此工程 */
  onDelete: () => void
}

/**
 * 工程操作菜单。
 *
 * 由右键或工程项上的「⋯」按钮呼出，提供重命名、归档与删除三项。
 * 归档可撤销，用普通色；删除不可撤销，用危险色。
 */
export function ProjectMenu({ projectName, onRename, onArchive, onDelete }: ProjectMenuProps) {
  return (
    <>
      <p className="rail-menu__status">{projectName}</p>
      <div className="rail-menu__separator" role="none" />
      <button type="button" role="menuitem" className="rail-menu__item" onClick={onRename}>
        重命名工程
      </button>
      <button type="button" role="menuitem" className="rail-menu__item" onClick={onArchive}>
        归档工程
      </button>
      <button
        type="button"
        role="menuitem"
        className="rail-menu__item rail-menu__item--danger"
        onClick={onDelete}
      >
        删除工程
      </button>
    </>
  )
}
