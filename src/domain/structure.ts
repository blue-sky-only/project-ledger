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
