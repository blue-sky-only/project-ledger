import type { Node } from './types'

/** 路线进度统计 */
export interface TrackProgress {
  /** 已完成节点数 */
  completed: number
  /** 节点总数 */
  total: number
  /** 进度百分比，0 到 100 */
  percent: number
  /** 是否存在需重新确认的节点 */
  hasRecheck: boolean
}

/**
 * 计算路线进度。
 *
 * 进度条填充比例 = 已完成节点数 ÷ 节点总数；
 * 存在需重新确认节点时，路线标记为已回退。
 */
export function computeTrackProgress(nodes: readonly Node[]): TrackProgress {
  const total = nodes.length
  const completed = nodes.filter((n) => n.status === 'completed').length
  const hasRecheck = nodes.some((n) => n.status === 'recheck')

  return {
    completed,
    total,
    percent: total === 0 ? 0 : (completed / total) * 100,
    hasRecheck,
  }
}

/**
 * 判断节点是否逾期。
 *
 * 截止日期早于今天（本地日历日）且节点未完成时判定为逾期。
 * today 为可注入参数，便于测试结果不随运行日期漂移。
 */
export function isOverdue(node: Node, today: string): boolean {
  if (node.status === 'completed') return false
  if (!node.dueDate) return false
  return node.dueDate < today
}

/**
 * 计算逾期天数。
 *
 * today 为 YYYY-MM-DD，node.dueDate 亦为 YYYY-MM-DD。
 */
export function overdueDays(node: Node, today: string): number {
  if (!isOverdue(node, today)) return 0
  const diff = Date.parse(`${today}T00:00:00`) - Date.parse(`${node.dueDate}T00:00:00`)
  return Math.round(diff / 86_400_000)
}
