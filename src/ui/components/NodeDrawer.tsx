import { useEffect, useState } from 'react'
import type { Issue, Node, Todo } from '@/domain/types'
import { ESC_PRIORITY, useEscapeClose } from '@/ui/escape'
import { CloseButton } from './CloseButton'

export interface NodeDrawerProps {
  node: Node
  todos: readonly Todo[]
  issues: readonly Issue[]
  /** 最近一次回退的原因，用于顶部提示条 */
  rollbackReason?: string
  onClose: () => void
  onUpdate: (patch: Partial<Pick<Node, 'title' | 'description' | 'owner' | 'dueDate'>>) => void
  onDelete: () => void
  onAddTodo: (title: string) => { ok: boolean; error?: string }
  onUpdateTodo: (todoId: string, title: string) => { ok: boolean; error?: string }
  onToggleTodo: (todoId: string, done: boolean) => void
  onRemoveTodo: (todoId: string) => void
  onAddIssue: (title: string, description?: string) => { ok: boolean; error?: string }
  onUpdateIssue: (
    issueId: string,
    title: string,
    resolution?: string,
  ) => { ok: boolean; error?: string }
  onResolveIssue: (issueId: string, resolution: string) => { ok: boolean; error?: string }
  onReopenIssue: (issueId: string) => void
  onRemoveIssue: (issueId: string) => void
  onComplete: () => { ok: boolean; error?: string }
  onConfirmComplete: () => void
  onRollback: (reason: string) => { ok: boolean; error?: string }
}

/**
 * 节点详情抽屉。
 *
 * 自上而下：标题、元信息与描述、代办清单、问题清单、操作区。
 */
export function NodeDrawer({
  node,
  todos,
  issues,
  rollbackReason,
  onClose,
  onUpdate,
  onDelete,
  onAddTodo,
  onUpdateTodo,
  onToggleTodo,
  onRemoveTodo,
  onAddIssue,
  onUpdateIssue,
  onResolveIssue,
  onReopenIssue,
  onRemoveIssue,
  onComplete,
  onConfirmComplete,
  onRollback,
}: NodeDrawerProps) {
  const [title, setTitle] = useState(node.title)
  const [owner, setOwner] = useState(node.owner ?? '')
  const [dueDate, setDueDate] = useState(node.dueDate ?? '')
  const [addingTodo, setAddingTodo] = useState(false)
  const [addingIssue, setAddingIssue] = useState(false)
  const [rollingBack, setRollingBack] = useState(false)
  const [rollbackReasonText, setRollbackReasonText] = useState('')
  const [todoTitle, setTodoTitle] = useState('')
  const [issueTitle, setIssueTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  /** 正在编辑的代办或问题，同一时刻只编辑一项 */
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null)
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editResolution, setEditResolution] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  /** 正在填写解决说明的问题 */
  const [resolvingIssueId, setResolvingIssueId] = useState<string | null>(null)
  const [resolveText, setResolveText] = useState('')
  const [resolveError, setResolveError] = useState<string | null>(null)

  // 抽屉保持打开时切换到另一个节点，重置为当前节点的内容与表单状态。
  // 只在节点变化时重置，避免覆盖用户正在输入的本地值。
  useEffect(() => {
    setTitle(node.title)
    setOwner(node.owner ?? '')
    setDueDate(node.dueDate ?? '')
    setAddingTodo(false)
    setAddingIssue(false)
    setRollingBack(false)
    setRollbackReasonText('')
    setTodoTitle('')
    setIssueTitle('')
    setError(null)
    setEditingTodoId(null)
    setEditingIssueId(null)
    setEditTitle('')
    setEditResolution('')
    setEditError(null)
    setResolvingIssueId(null)
    setResolveText('')
    setResolveError(null)
  }, [node.id])

  // 完成条件：全部代办已勾选完成，且全部问题已解决。
  const undoneTodos = todos.filter((t) => !t.done).length
  const openIssues = issues.filter((i) => i.status === 'open').length
  const canComplete = undoneTodos === 0 && openIssues === 0
  const missingHint = `还有 ${undoneTodos} 项代办未完成，${openIssues} 个问题未解决`

  function handleAddTodo(event: React.FormEvent) {
    event.preventDefault()
    const result = onAddTodo(todoTitle)
    if (!result.ok) {
      setError(result.error ?? '标题不能为空')
      return
    }
    setError(null)
    setTodoTitle('')
    setAddingTodo(false)
  }

  function handleAddIssue(event: React.FormEvent) {
    event.preventDefault()
    const result = onAddIssue(issueTitle)
    if (!result.ok) {
      setError(result.error ?? '标题不能为空')
      return
    }
    setError(null)
    setIssueTitle('')
    setAddingIssue(false)
  }

  /** 开始编辑代办标题 */
  function startEditTodo(todo: Todo) {
    setEditingTodoId(todo.id)
    setEditingIssueId(null)
    setEditTitle(todo.title)
    setEditResolution('')
    setEditError(null)
    setAddingTodo(false)
    setAddingIssue(false)
    setResolvingIssueId(null)
    setResolveText('')
    setResolveError(null)
  }

  /** 开始编辑问题标题；已解决的问题同时编辑解决说明 */
  function startEditIssue(issue: Issue) {
    setEditingIssueId(issue.id)
    setEditingTodoId(null)
    setEditTitle(issue.title)
    setEditResolution(issue.resolution ?? '')
    setEditError(null)
    setAddingTodo(false)
    setAddingIssue(false)
    setResolvingIssueId(null)
    setResolveText('')
    setResolveError(null)
  }

  function cancelEdit() {
    setEditingTodoId(null)
    setEditingIssueId(null)
    setEditTitle('')
    setEditResolution('')
    setEditError(null)
  }

  function handleUpdateTodo(event: React.FormEvent) {
    event.preventDefault()
    if (!editingTodoId) return

    const result = onUpdateTodo(editingTodoId, editTitle)
    if (!result.ok) {
      setEditError(result.error ?? '标题不能为空')
      return
    }
    cancelEdit()
  }

  function handleUpdateIssue(event: React.FormEvent) {
    event.preventDefault()
    if (!editingIssueId) return

    const issue = issues.find((i) => i.id === editingIssueId)
    const result =
      issue?.status === 'resolved'
        ? onUpdateIssue(editingIssueId, editTitle, editResolution)
        : onUpdateIssue(editingIssueId, editTitle)
    if (!result.ok) {
      setEditError(result.error ?? '标题不能为空')
      return
    }
    cancelEdit()
  }

  /** 展开解决说明表单；再次解决时预填旧说明 */
  function startResolveIssue(issue: Issue) {
    setResolvingIssueId(issue.id)
    setResolveText(issue.resolution ?? '')
    setResolveError(null)
    setEditingTodoId(null)
    setEditingIssueId(null)
    setEditResolution('')
    setAddingTodo(false)
    setAddingIssue(false)
  }

  function cancelResolveIssue() {
    setResolvingIssueId(null)
    setResolveText('')
    setResolveError(null)
  }

  // 抽屉内是否展开了表单；展开时 Esc 只收起表单，不关闭抽屉。
  const hasOpenForm =
    resolvingIssueId !== null ||
    editingIssueId !== null ||
    editingTodoId !== null ||
    addingIssue ||
    addingTodo ||
    rollingBack

  /** 收起当前展开的表单，按展开顺序从内到外 */
  function closeTopForm() {
    if (resolvingIssueId !== null) {
      cancelResolveIssue()
      return
    }
    if (editingIssueId !== null || editingTodoId !== null) {
      cancelEdit()
      return
    }
    if (addingIssue) {
      setAddingIssue(false)
      setError(null)
      return
    }
    if (addingTodo) {
      setAddingTodo(false)
      setError(null)
      return
    }
    if (rollingBack) {
      setRollingBack(false)
      setError(null)
    }
  }

  useEscapeClose(closeTopForm, ESC_PRIORITY.form, hasOpenForm)

  function handleResolveIssue(event: React.FormEvent) {
    event.preventDefault()
    if (!resolvingIssueId) return

    if (!resolveText.trim()) {
      setResolveError('解决说明不能为空')
      return
    }

    const result = onResolveIssue(resolvingIssueId, resolveText)
    if (!result.ok) {
      setResolveError(result.error ?? '解决说明不能为空')
      return
    }
    cancelResolveIssue()
  }

  function handleRollback(event: React.FormEvent) {
    event.preventDefault()
    const result = onRollback(rollbackReasonText)
    if (!result.ok) {
      setError(result.error ?? '回退原因不能为空')
      return
    }
    setError(null)
    setRollingBack(false)
    setRollbackReasonText('')
  }

  return (
    <aside className="drawer" role="dialog" aria-modal="true" aria-label={node.title}>
      <header className="drawer__head">
        <h2 className="drawer__title">{node.title}</h2>
        <button type="button" className="drawer__close" aria-label="关闭详情" onClick={onClose}>
          ×
        </button>
      </header>

      {rollbackReason ? (
        <p className="drawer__notice">该节点已退回，原因：{rollbackReason}</p>
      ) : null}

      <div className="drawer__body">
        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-title">
            节点标题
          </label>
          <input
            id="drawer-title"
            className="drawer__input"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => onUpdate({ title })}
          />
        </div>

        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-owner">
            负责人
          </label>
          <input
            id="drawer-owner"
            className="drawer__input"
            type="text"
            value={owner}
            onChange={(event) => {
              setOwner(event.target.value)
              onUpdate({ owner: event.target.value })
            }}
          />
        </div>

        <div className="drawer__field">
          <label className="drawer__label" htmlFor="drawer-due">
            截止日期
          </label>
          <input
            id="drawer-due"
            className="drawer__input"
            type="date"
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value)
              onUpdate({ dueDate: event.target.value })
            }}
          />
        </div>

        <section className="drawer__section">
          <div className="drawer__section-head">
            <h3 className="drawer__section-title">代办</h3>
            <button type="button" className="drawer__section-action" onClick={() => setAddingTodo(true)}>
              新增代办
            </button>
          </div>

          {addingTodo ? (
            <form className="drawer__form" onSubmit={handleAddTodo}>
              <CloseButton
                label="关闭新增代办"
                onClick={() => {
                  setAddingTodo(false)
                  setError(null)
                }}
              />
              <label className="drawer__label" htmlFor="drawer-todo">
                代办内容
              </label>
              <input
                id="drawer-todo"
                className="drawer__input"
                type="text"
                value={todoTitle}
                onChange={(event) => {
                  setTodoTitle(event.target.value)
                  setError(null)
                }}
              />
              {error ? <p className="drawer__error">{error}</p> : null}
              <div className="drawer__form-actions">
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    setAddingTodo(false)
                    setError(null)
                  }}
                >
                  取消
                </button>
                <button type="submit" className="button button--small button--primary">
                  添加代办
                </button>
              </div>
            </form>
          ) : null}

          <ul className="drawer__list">
            {todos.map((todo) => (
              <li key={todo.id} className="drawer__list-item">
                {editingTodoId === todo.id ? (
                  <form className="drawer__edit-form" onSubmit={handleUpdateTodo}>
                    <CloseButton label="关闭代办编辑" onClick={cancelEdit} />
                    <input
                      className="drawer__input"
                      type="text"
                      aria-label="代办内容"
                      value={editTitle}
                      onChange={(event) => {
                        setEditTitle(event.target.value)
                        setEditError(null)
                      }}
                      autoFocus
                    />
                    {editError ? <p className="drawer__error">{editError}</p> : null}
                    <div className="drawer__form-actions">
                      <button type="button" className="button button--small" onClick={cancelEdit}>
                        取消
                      </button>
                      <button type="submit" className="button button--small button--primary">
                        保存
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <label className="drawer__check">
                      <input
                        type="checkbox"
                        checked={todo.done}
                        aria-label={todo.title}
                        onChange={(event) => onToggleTodo(todo.id, event.target.checked)}
                      />
                      <span className={todo.done ? 'drawer__todo--done' : undefined}>
                        {todo.title}
                      </span>
                    </label>
                    <div className="drawer__item-actions">
                      <button
                        type="button"
                        className="drawer__section-action"
                        aria-label={`编辑代办 ${todo.title}`}
                        onClick={() => startEditTodo(todo)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="drawer__remove"
                        aria-label={`删除代办 ${todo.title}`}
                        onClick={() => onRemoveTodo(todo.id)}
                      >
                        ×
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="drawer__section">
          <div className="drawer__section-head">
            <h3 className="drawer__section-title">问题</h3>
            <button type="button" className="drawer__section-action" onClick={() => setAddingIssue(true)}>
              新增问题
            </button>
          </div>

          {addingIssue ? (
            <form className="drawer__form" onSubmit={handleAddIssue}>
              <CloseButton
                label="关闭新增问题"
                onClick={() => {
                  setAddingIssue(false)
                  setError(null)
                }}
              />
              <label className="drawer__label" htmlFor="drawer-issue">
                问题标题
              </label>
              <input
                id="drawer-issue"
                className="drawer__input"
                type="text"
                value={issueTitle}
                onChange={(event) => {
                  setIssueTitle(event.target.value)
                  setError(null)
                }}
              />
              {error ? <p className="drawer__error">{error}</p> : null}
              <div className="drawer__form-actions">
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    setAddingIssue(false)
                    setError(null)
                  }}
                >
                  取消
                </button>
                <button type="submit" className="button button--small button--primary">
                  添加问题
                </button>
              </div>
            </form>
          ) : null}

          <ul className="drawer__list">
            {issues.map((issue) => (
              <li key={issue.id} className="drawer__list-item drawer__list-item--issue">
                {editingIssueId === issue.id ? (
                  <form className="drawer__edit-form" onSubmit={handleUpdateIssue}>
                    <CloseButton label="关闭问题编辑" onClick={cancelEdit} />
                    <input
                      className="drawer__input"
                      type="text"
                      aria-label="问题标题"
                      value={editTitle}
                      onChange={(event) => {
                        setEditTitle(event.target.value)
                        setEditError(null)
                      }}
                      autoFocus
                    />
                    {issue.status === 'resolved' ? (
                      <>
                        <label className="drawer__label" htmlFor="drawer-edit-issue-resolution">
                          解决说明
                        </label>
                        <textarea
                          id="drawer-edit-issue-resolution"
                          className="drawer__input drawer__textarea"
                          rows={3}
                          value={editResolution}
                          onChange={(event) => {
                            setEditResolution(event.target.value)
                            setEditError(null)
                          }}
                        />
                      </>
                    ) : null}
                    {editError ? <p className="drawer__error">{editError}</p> : null}
                    <div className="drawer__form-actions">
                      <button type="button" className="button button--small" onClick={cancelEdit}>
                        取消
                      </button>
                      <button type="submit" className="button button--small button--primary">
                        保存
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="drawer__issue">
                      <span
                        className={
                          issue.status === 'open' ? 'drawer__issue--open' : 'drawer__issue--done'
                        }
                      >
                        {issue.title}
                      </span>
                      {issue.resolution ? (
                        <span className="drawer__issue-resolution">{issue.resolution}</span>
                      ) : null}
                    </div>
                    {issue.status === 'open' && resolvingIssueId === issue.id ? (
                      <form className="drawer__edit-form" onSubmit={handleResolveIssue}>
                        <CloseButton label="关闭解决说明" onClick={cancelResolveIssue} />
                        <label className="drawer__label" htmlFor={`drawer-resolve-${issue.id}`}>
                          解决说明
                        </label>
                        <textarea
                          id={`drawer-resolve-${issue.id}`}
                          className="drawer__input drawer__textarea"
                          rows={3}
                          placeholder="是什么问题、怎么解决的？"
                          value={resolveText}
                          onChange={(event) => {
                            setResolveText(event.target.value)
                            setResolveError(null)
                          }}
                          autoFocus
                        />
                        {resolveError ? <p className="drawer__error">{resolveError}</p> : null}
                        <div className="drawer__form-actions">
                          <button
                            type="button"
                            className="button button--small"
                            onClick={cancelResolveIssue}
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            className="button button--small button--primary"
                            disabled={!resolveText.trim()}
                            title={resolveText.trim() ? undefined : '解决说明不能为空'}
                          >
                            确认解决
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="drawer__issue-actions">
                        <button
                          type="button"
                          className="drawer__section-action"
                          aria-label={`编辑问题 ${issue.title}`}
                          onClick={() => startEditIssue(issue)}
                        >
                          编辑
                        </button>
                        {issue.status === 'open' ? (
                          <button
                            type="button"
                            className="drawer__section-action"
                            onClick={() => startResolveIssue(issue)}
                          >
                            标记解决
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="drawer__section-action"
                            onClick={() => onReopenIssue(issue.id)}
                          >
                            撤销解决
                          </button>
                        )}
                        <button
                          type="button"
                          className="drawer__remove"
                          aria-label={`删除问题 ${issue.title}`}
                          onClick={() => onRemoveIssue(issue.id)}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="drawer__foot">
        {node.status === 'active' && !node.awaitingConfirm ? (
          <button
            type="button"
            className="button button--primary drawer__primary"
            disabled={!canComplete}
            title={canComplete ? undefined : missingHint}
            onClick={onComplete}
          >
            标记完成
          </button>
        ) : null}

        {node.status === 'active' && node.awaitingConfirm ? (
          <>
            <p className="drawer__hint">该节点内容此前已确认，可直接完成。</p>
            <button
              type="button"
              className="button button--primary drawer__primary"
              onClick={onConfirmComplete}
            >
              确认完成
            </button>
          </>
        ) : null}

        {(node.status === 'completed' || node.status === 'recheck') && !rollingBack ? (
          <button
            type="button"
            className="button drawer__secondary"
            onClick={() => setRollingBack(true)}
          >
            回退此节点
          </button>
        ) : null}

        {rollingBack ? (
          <form className="drawer__form" onSubmit={handleRollback}>
            <CloseButton
              label="关闭回退原因"
              onClick={() => {
                setRollingBack(false)
                setError(null)
              }}
            />
            <label className="drawer__label" htmlFor="drawer-rollback">
              回退原因
            </label>
            <input
              id="drawer-rollback"
              className="drawer__input"
              type="text"
              placeholder="为什么退回这一步？"
              value={rollbackReasonText}
              onChange={(event) => {
                setRollbackReasonText(event.target.value)
                setError(null)
              }}
            />
            {error ? <p className="drawer__error">{error}</p> : null}
            <div className="drawer__form-actions">
              <button
                type="button"
                className="button button--small"
                onClick={() => {
                  setRollingBack(false)
                  setError(null)
                }}
              >
                取消
              </button>
              <button
                type="submit"
                className="button button--small button--primary"
                disabled={!rollbackReasonText.trim()}
              >
                确认回退
              </button>
            </div>
          </form>
        ) : null}

        <button type="button" className="drawer__delete" onClick={onDelete}>
          删除节点
        </button>
      </footer>
    </aside>
  )
}
