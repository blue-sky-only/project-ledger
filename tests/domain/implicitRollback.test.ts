import { describe, expect, it } from 'vitest'
import { applyContentEdit, detectImplicitRollback } from '@/domain/implicitRollback'
import type { EditOperation } from '@/domain/implicitRollback'
import type { Node } from '@/domain/types'

function makeNode(partial: Partial<Node> = {}): Node {
  return {
    id: 'a',
    trackId: 'track-1',
    title: '设备进场',
    status: 'completed',
    awaitingConfirm: false,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('detectImplicitRollback', () => {
  it('新增未完成的代办触发回退', () => {
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'a',
      title: '进场通道报批',
      done: false,
    }

    expect(detectImplicitRollback(op, makeNode())).not.toBeNull()
  })

  it('新增未完成的代办时原因文本包含代办标题', () => {
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'a',
      title: '进场通道报批',
      done: false,
    }

    const reason = detectImplicitRollback(op, makeNode())

    expect(reason).toContain('进场通道报批')
    expect(reason).toContain('代办')
  })

  it('新增已完成的代办不触发回退', () => {
    const op: EditOperation = { kind: 'todoAdded', nodeId: 'a', title: '叉车租赁到位', done: true }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('取消勾选已完成的代办触发回退', () => {
    const op: EditOperation = {
      kind: 'todoToggled',
      nodeId: 'a',
      title: '叉车租赁到位',
      done: false,
    }

    expect(detectImplicitRollback(op, makeNode())).not.toBeNull()
  })

  it('勾选代办不触发回退', () => {
    const op: EditOperation = {
      kind: 'todoToggled',
      nodeId: 'a',
      title: '叉车租赁到位',
      done: true,
    }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('新增未解决的问题触发回退', () => {
    const op: EditOperation = {
      kind: 'issueAdded',
      nodeId: 'a',
      title: '临时用电未接驳',
      status: 'open',
    }

    expect(detectImplicitRollback(op, makeNode())).not.toBeNull()
  })

  it('新增已解决的问题不触发回退', () => {
    const op: EditOperation = {
      kind: 'issueAdded',
      nodeId: 'a',
      title: '临时用电未接驳',
      status: 'resolved',
    }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('撤销问题解决触发回退', () => {
    const op: EditOperation = { kind: 'issueReopened', nodeId: 'a', title: '临时用电未接驳' }

    expect(detectImplicitRollback(op, makeNode())).not.toBeNull()
  })

  it('撤销问题解决时原因文本包含问题标题', () => {
    const op: EditOperation = { kind: 'issueReopened', nodeId: 'a', title: '临时用电未接驳' }

    const reason = detectImplicitRollback(op, makeNode())

    expect(reason).toContain('临时用电未接驳')
  })

  it('删除代办不触发回退', () => {
    const op: EditOperation = { kind: 'todoRemoved', nodeId: 'a', title: '叉车租赁到位' }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('删除问题不触发回退', () => {
    const op: EditOperation = { kind: 'issueRemoved', nodeId: 'a', title: '临时用电未接驳' }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('标记问题解决不触发回退', () => {
    const op: EditOperation = { kind: 'issueResolved', nodeId: 'a', title: '临时用电未接驳' }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('编辑节点文本不触发回退', () => {
    const op: EditOperation = { kind: 'nodeEdited', nodeId: 'a' }

    expect(detectImplicitRollback(op, makeNode())).toBeNull()
  })

  it('节点不是已完成状态时不触发回退', () => {
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'a',
      title: '进场通道报批',
      done: false,
    }

    expect(detectImplicitRollback(op, makeNode({ status: 'active' }))).toBeNull()
    expect(detectImplicitRollback(op, makeNode({ status: 'pending' }))).toBeNull()
    expect(detectImplicitRollback(op, makeNode({ status: 'recheck' }))).toBeNull()
  })

  it('操作属于其他节点时不触发回退', () => {
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'b',
      title: '进场通道报批',
      done: false,
    }

    expect(detectImplicitRollback(op, makeNode({ id: 'a' }))).toBeNull()
  })
})

describe('applyContentEdit', () => {
  it('待确认完成的节点被新增未完成代办后不再能跳过校验', () => {
    const node = makeNode({ status: 'active', awaitingConfirm: true })
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'a',
      title: '进场通道报批',
      done: false,
    }

    const result = applyContentEdit(node, op)

    expect(result.awaitingConfirm).toBe(false)
  })

  it('待确认完成的节点被新增未解决问题后不再能跳过校验', () => {
    const node = makeNode({ status: 'active', awaitingConfirm: true })
    const op: EditOperation = {
      kind: 'issueAdded',
      nodeId: 'a',
      title: '临时用电未接驳',
      status: 'open',
    }

    const result = applyContentEdit(node, op)

    expect(result.awaitingConfirm).toBe(false)
  })

  it('待确认完成的节点仅编辑文本时仍可跳过校验', () => {
    const node = makeNode({ status: 'active', awaitingConfirm: true })
    const op: EditOperation = { kind: 'nodeEdited', nodeId: 'a' }

    const result = applyContentEdit(node, op)

    expect(result.awaitingConfirm).toBe(true)
  })

  it('待确认完成的节点取消勾选代办后不再能跳过校验', () => {
    const node = makeNode({ status: 'active', awaitingConfirm: true })
    const op: EditOperation = {
      kind: 'todoToggled',
      nodeId: 'a',
      title: '叉车租赁到位',
      done: false,
    }

    const result = applyContentEdit(node, op)

    expect(result.awaitingConfirm).toBe(false)
  })

  it('不修改传入的节点对象', () => {
    const node = makeNode({ status: 'active', awaitingConfirm: true })
    const op: EditOperation = {
      kind: 'todoAdded',
      nodeId: 'a',
      title: '进场通道报批',
      done: false,
    }

    applyContentEdit(node, op)

    expect(node.awaitingConfirm).toBe(true)
  })
})
