/**
 * 领域层类型定义。
 *
 * 对应 docs/requirements.md 第 3 节「数据模型」。本层为纯类型与纯函数，
 * 不依赖 IndexedDB、不依赖 React。
 */

/** 节点状态：未开始 / 进行中 / 已完成 / 需重新确认 */
export type NodeStatus = 'pending' | 'active' | 'completed' | 'recheck'

/** 问题状态：未解决 / 已解决 */
export type IssueStatus = 'open' | 'resolved'

export interface Project {
  id: string
  name: string
  description?: string
  /** 绑定的工程目录名；未绑定项目根目录时为空 */
  directoryName?: string
  /** 工程在项目栏中的展示顺序，稠密整数 0..n-1 */
  order: number
  createdAt: string
  updatedAt: string
  /** 归档时间；字段缺失表示工程未归档 */
  archivedAt?: string
}

export interface Track {
  id: string
  projectId: string
  name: string
  /** 路线在项目内的展示顺序 */
  order: number
  createdAt: string
}

export interface Node {
  id: string
  trackId: string
  title: string
  description?: string
  owner?: string
  /** 截止日期，格式 YYYY-MM-DD，本地日历日 */
  dueDate?: string
  status: NodeStatus
  /**
   * 区分 active 的两种推进语义：
   * false = 正常推进中，必须满足完成条件；
   * true  = 处于需重新确认恢复链中，可直接确认完成。
   */
  awaitingConfirm: boolean
  /** 节点在路线内的顺序，稠密整数 0..n-1 */
  order: number
  completedAt?: string
  /** 最近一次被回退的原因文本 */
  rollbackReason?: string
  /** 最近一次被回退的时间 */
  rollbackAt?: string
  createdAt: string
}

export interface Todo {
  id: string
  nodeId: string
  title: string
  done: boolean
  createdAt: string
}

export interface Issue {
  id: string
  nodeId: string
  title: string
  description?: string
  status: IssueStatus
  /** 解决说明 */
  resolution?: string
  createdAt: string
  resolvedAt?: string
}

/** 重算后节点的状态结果 */
export interface NodeStateResult {
  status: NodeStatus
  awaitingConfirm: boolean
}
