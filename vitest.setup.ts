import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom 没有原生 PointerEvent，拖拽用例需要一个最小可用实现。
if (typeof globalThis.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number
    readonly pointerType: string
    readonly isPrimary: boolean

    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params)
      this.pointerId = params.pointerId ?? 1
      this.pointerType = params.pointerType ?? 'mouse'
      this.isPrimary = params.isPrimary ?? true
    }
  }

  globalThis.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent
}
