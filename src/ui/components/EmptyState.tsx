/**
 * 空状态。
 *
 * 三个层级各有对应空状态：没有工程、没有路线、没有节点。
 */
export interface EmptyStateProps {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <h2 className="empty-state__title">{title}</h2>
      <p className="empty-state__description">{description}</p>
      <button type="button" className="button button--primary" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  )
}
