import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'

/**
 * 导出搭台交接凭证。
 * 已签发凭证一律使用 handoff.voucher（签发时刻冻结的坐标与结论），
 * 不读取之后可能已失效或重算的演算，保证旧凭证可追溯。
 * 缺少冻结快照的旧数据回退到当前演算快照。
 */
export function exportHandoff(handoff: Handoff, run?: Snapshot) {
  const voucher = handoff.voucher
  const payload = {
    workspace: meta.title,
    scenario: meta.scenario,
    schema: 'orchestra-handoff-voucher/v2',
    exportedAt: new Date().toISOString(),
    handoff: {
      runId: handoff.runId,
      signedAt: handoff.at,
      note: handoff.note,
      confirmedBy: handoff.confirmedBy ?? null,
      confirmedAt: handoff.confirmedAt ?? null,
    },
    voucher: voucher ?? null,
    // 兼容旧读取方：凭证内同时保留 run 快照
    run: voucher
      ? {
          id: voucher.runId,
          at: voucher.runAt,
          scenario: voucher.scenario,
          parameters: voucher.parameters,
          result: voucher.result,
        }
      : run
        ? {
            id: run.id,
            at: run.at,
            scenario: run.scenario,
            parameters: run.parameters,
            result: run.result,
          }
        : null,
  }
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-voucher-' + handoff.runId.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
