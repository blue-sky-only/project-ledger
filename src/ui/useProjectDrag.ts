import { useCallback, useEffect, useRef, useState } from 'react'
import type { Project } from '@/domain/types'

/** 拖拽 hook 的入参 */
export interface UseProjectDragOptions {
  /** 工程按当前展示顺序排列 */
  projects: readonly Project[]
  /** 落点提交，targetIndex 是移除被拖动工程后的下标 */
  onMove: (projectId: string, targetIndex: number) => void
}

/** 拖拽 hook 的返回值 */
export interface UseProjectDrag {
  /** 工程列表容器，拖拽时用于测量各项位置 */
  listRef: React.RefObject<HTMLUListElement | null>
  /** 正在拖动的工程 id */
  draggingId: string | null
  /** 拖拽中的预览顺序（工程 id 列表），null 表示不在拖拽 */
  previewIds: string[] | null
  /** 手柄按下 */
  onHandlePointerDown: (event: React.PointerEvent<HTMLButtonElement>, projectId: string) => void
  /** 手柄移动 */
  onHandlePointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void
  /** 手柄抬起 */
  onHandlePointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void
  /** 拖拽取消 */
  onHandlePointerCancel: () => void
}

/**
 * 工程列表的拖拽排序。
 *
 * 用 Pointer Events 自实现，不引入第三方拖拽库：
 * 按下手柄后捕获指针，拖动过程中按指针位置计算落点并给出预览顺序，
 * 松手时提交最终下标，取消或指针中断时放弃本次拖拽。
 *
 * 拖拽预览会重排列表元素，浏览器随之释放指针捕获，
 * 之后的事件会落到别的元素上；因此拖拽期间同时在文档上监听指针事件，
 * 保证松手时一定能提交落点。
 */
export function useProjectDrag({ projects, onMove }: UseProjectDragOptions): UseProjectDrag {
  const listRef = useRef<HTMLUListElement | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [previewIds, setPreviewIds] = useState<string[] | null>(null)
  /** 当前落点下标 */
  const targetRef = useRef(0)
  /** 正在拖动的工程 id，拖拽期间的回调从这里取当前值 */
  const draggingRef = useRef<string | null>(null)
  /** 拖拽期间挂在文档上的监听，结束拖拽时移除 */
  const stopListeningRef = useRef<(() => void) | null>(null)
  /** 最新的入参，拖拽期间的回调从这里取当前值 */
  const latestRef = useRef({ projects, onMove })
  latestRef.current = { projects, onMove }

  /** 结束拖拽：清除拖拽状态与文档监听 */
  const stopDragging = useCallback(() => {
    stopListeningRef.current?.()
    stopListeningRef.current = null
    draggingRef.current = null
    targetRef.current = 0
    setDraggingId(null)
    setPreviewIds(null)
  }, [])

  /** 按指针位置计算落点下标（移除被拖动工程后的下标） */
  const computeTargetIndex = useCallback((clientY: number, dragging: string): number => {
    const list = listRef.current
    if (!list) return 0

    const others = Array.from(
      list.querySelectorAll<HTMLElement>('.project-rail__entry'),
    ).filter((element) => element.dataset.projectId !== dragging)

    for (let index = 0; index < others.length; index += 1) {
      const rect = others[index]?.getBoundingClientRect()
      if (!rect) continue
      if (clientY < rect.top + rect.height / 2) return index
    }
    return others.length
  }, [])

  /** 指针移动：更新落点并给出预览顺序 */
  const moveTo = useCallback(
    (clientY: number) => {
      const dragging = draggingRef.current
      if (!dragging) return

      const target = computeTargetIndex(clientY, dragging)
      targetRef.current = target

      const others = latestRef.current.projects
        .filter((project) => project.id !== dragging)
        .map((project) => project.id)
      setPreviewIds([...others.slice(0, target), dragging, ...others.slice(target)])
    },
    [computeTargetIndex],
  )

  /** 指针抬起：提交落点 */
  const commit = useCallback(() => {
    const dragging = draggingRef.current
    const target = targetRef.current
    stopDragging()
    if (!dragging) return

    latestRef.current.onMove(dragging, target)
  }, [stopDragging])

  // 组件卸载时移除遗留的文档监听
  useEffect(() => {
    return () => {
      stopListeningRef.current?.()
    }
  }, [])

  const onHandlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, projectId: string) => {
      if (event.button !== 0) return

      const element = event.currentTarget
      // jsdom 等环境没有指针捕获能力，缺失时按普通指针事件处理；
      // 指针已失效时捕获会抛错，此时同样按普通指针事件处理，不能中断拖拽。
      if (typeof element.setPointerCapture === 'function') {
        try {
          element.setPointerCapture(event.pointerId)
        } catch {
          // 忽略捕获失败，文档级监听仍能完成这次拖拽
        }
      }

      // 拖拽期间在文档上监听，保证指针离开手柄后仍能收到移动与抬起事件。
      stopListeningRef.current?.()
      const onPointerMove = (moveEvent: PointerEvent) => moveTo(moveEvent.clientY)
      const onPointerUp = () => commit()
      const onPointerCancel = () => stopDragging()
      document.addEventListener('pointermove', onPointerMove)
      document.addEventListener('pointerup', onPointerUp)
      document.addEventListener('pointercancel', onPointerCancel)
      stopListeningRef.current = () => {
        document.removeEventListener('pointermove', onPointerMove)
        document.removeEventListener('pointerup', onPointerUp)
        document.removeEventListener('pointercancel', onPointerCancel)
      }

      draggingRef.current = projectId
      targetRef.current = 0
      setDraggingId(projectId)
      setPreviewIds(latestRef.current.projects.map((project) => project.id))
    },
    [commit, moveTo, stopDragging],
  )

  const onHandlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      moveTo(event.clientY)
    },
    [moveTo],
  )

  const onHandlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const element = event.currentTarget
      if (
        typeof element.releasePointerCapture === 'function' &&
        typeof element.hasPointerCapture === 'function' &&
        element.hasPointerCapture(event.pointerId)
      ) {
        element.releasePointerCapture(event.pointerId)
      }

      commit()
    },
    [commit],
  )

  const onHandlePointerCancel = useCallback(() => {
    stopDragging()
  }, [stopDragging])

  return {
    listRef,
    draggingId,
    previewIds,
    onHandlePointerDown,
    onHandlePointerMove,
    onHandlePointerUp,
    onHandlePointerCancel,
  }
}
