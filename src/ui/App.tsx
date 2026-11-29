import { useState } from 'react'

/**
 * 应用主外壳。
 * 当前节点 1 仅提供最小骨架，后续节点逐步填充项目栏、路线泳道与详情抽屉。
 */
export function App() {
  const [count, setCount] = useState(0)

  return (
    <main>
      <h1>工程项目推进台账</h1>
      <button type="button" onClick={() => setCount((c) => c + 1)}>
        占位按钮 {count}
      </button>
    </main>
  )
}
