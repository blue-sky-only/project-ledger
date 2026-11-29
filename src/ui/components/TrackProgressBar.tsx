import { computeTrackProgress } from '@/domain/progress'
import type { Node } from '@/domain/types'

export interface TrackProgressBarProps {
  nodes: readonly Node[]
}

/**
 * 路线进度条。
 *
 * 填充比例 = 已完成节点数 ÷ 节点总数；
 * 存在需重新确认节点时转为朱红，标记该路线已回退。
 */
export function TrackProgressBar({ nodes }: TrackProgressBarProps) {
  const progress = computeTrackProgress(nodes)
  const percent = Number(progress.percent.toFixed(2))

  return (
    <div className="track__progress-wrap">
      <div
        className={
          progress.hasRecheck ? 'track__progress track__progress--recheck' : 'track__progress'
        }
        role="progressbar"
        aria-valuenow={progress.completed}
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-label={`${progress.completed}/${progress.total} 完成`}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      <span className="track__progress-label">
        {progress.completed}/{progress.total} 完成
      </span>
      {progress.hasRecheck ? <span className="track__recheck-flag">已回退</span> : null}
    </div>
  )
}
