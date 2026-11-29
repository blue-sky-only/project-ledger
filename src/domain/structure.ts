import { applyStatuses, recomputeStatuses } from './status'
import type { Node } from './types'

/**
 * 按 order 升序排序并将 order 重排为稠密整数 0..n-1。
 *
 * 返回新数组与新对象，不修改传入的节点。
 */
export function reindexOrders(nodes: readonly Node[]): Node[] {
  return [...nodes]
    .sort((a, b) => a.order - b.order)
    .map((node, index) => ({ ...node, order: index }))
}

/**
 * 按数组现有顺序把 order 重排为稠密整数 0..n-1。
 *
 * 与 reindexOrders 的区别：本函数不重新排序，只按当前数组位置赋序。
 * 插入与拖拽已经算好了顺序，不能再按旧 order 排一次。
 */
function assignOrders(nodes: readonly Node[]): Node[] {
  return nodes.map((node, index) => ({ ...node, order: index }))
}

/** 取出某条路线内按 order 升序排列的节点 */
function orderedOfTrack(nodes: readonly Node[], trackId: string): Node[] {
  return nodes.filter((node) => node.trackId === trackId).sort((a, b) => a.order - b.order)
}

/**
 * 在指定路线中新增节点，插入位置为当前推进点之后。
 *
 * 规则（对应 docs/requirements.md 5.1）：新节点只能插在推进点之后，
 * 保证「已完成节点构成路线前缀」这条不变式。
 */
export function insertNode(nodes: readonly Node[], trackId: string, node: Node): Node[] {
  const trackNodes = orderedOfTrack(nodes, trackId)
  const derived = recomputeStatuses(trackId, nodes)

  const activeIndex = trackNodes.findIndex((n) => derived.get(n.id)?.status === 'active')
  const insertIndex = activeIndex >= 0 ? activeIndex + 1 : trackNodes.length

  const inserted: Node = {
    ...node,
    trackId,
    status: 'pending',
    awaitingConfirm: false,
    order: insertIndex,
  }

  const reordered = [
    ...trackNodes.slice(0, insertIndex),
    inserted,
    ...trackNodes.slice(insertIndex),
  ]

  const others = nodes.filter((n) => n.trackId !== trackId)
  const merged = [...others, ...assignOrders(reordered)]

  return applyStatuses(merged, trackId)
}

/** 拖拽落点相对目标节点的位置 */
export type DropPosition = 'before' | 'after'

/**
 * 拖拽调整节点顺序。
 *
 * 规则（对应 docs/requirements.md 5.2）：仅 pending 节点可拖动，
 * 且只能在当前推进点之后的 pending 节点之间调整。
 */
export function moveNode(
  nodes: readonly Node[],
  nodeId: string,
  position: DropPosition,
  targetId: string,
): Node[] {
  const source = nodes.find((n) => n.id === nodeId)
  const target = nodes.find((n) => n.id === targetId)
  if (!source || !target) return [...nodes]
  if (nodeId === targetId) return [...nodes]

  // 已推进过的节点位置锁定。
  if (source.status !== 'pending') return [...nodes]

  const trackNodes = orderedOfTrack(nodes, source.trackId)
  const derived = recomputeStatuses(source.trackId, nodes)
  const activeNode = trackNodes.find((n) => derived.get(n.id)?.status === 'active')

  // 落点必须在推进点之后，且落点节点同为 pending。
  if (activeNode && target.order <= activeNode.order) return [...nodes]
  if (target.status !== 'pending') return [...nodes]

  const withoutSource = trackNodes.filter((n) => n.id !== nodeId)
  const targetIndex = withoutSource.findIndex((n) => n.id === targetId)
  if (targetIndex < 0) return [...nodes]

  const insertIndex = position === 'before' ? targetIndex : targetIndex + 1
  const reordered = [...withoutSource]
  reordered.splice(insertIndex, 0, source)

  const reindexed = assignOrders(reordered)
  const others = nodes.filter((n) => n.trackId !== source.trackId)
  const merged = [...others, ...reindexed]

  return applyStatuses(merged, source.trackId)
}

/** 节点是否可以拖动：仅 pending 节点可拖 */
export function canDragNode(node: Node): boolean {
  return node.status === 'pending'
}

/** 节点是否可以删除：已完成节点需先回退 */
export function canDeleteNode(node: Node): boolean {
  return node.status !== 'completed'
}

/**
 * 删除节点。
 *
 * 规则（对应 docs/requirements.md 5.3）：已完成节点不允许删除；
 * 删除后重排 order 并重算状态，推进点由其后第一个非完成节点接管。
 */
export function removeNode(nodes: readonly Node[], nodeId: string): Node[] {
  const target = nodes.find((n) => n.id === nodeId)
  if (!target) return [...nodes]
  if (!canDeleteNode(target)) return [...nodes]

  const remaining = nodes.filter((n) => n.id !== nodeId)
  const trackNodes = orderedOfTrack(remaining, target.trackId)
  const reindexed = assignOrders(trackNodes)
  const others = nodes.filter((n) => n.trackId !== target.trackId)
  const merged = [...others, ...reindexed]

  return applyStatuses(merged, target.trackId)
}
