import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, STORAGE_KEY } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import { geometryKey, isRunCurrent, num } from './invalidation'
import type {
  Confirmation, Handoff, Item, Parameters, Role, State, Voucher, VoucherCoordinate,
} from './types'

const REVIEWER_LABEL = '复核员'

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    confirmations: [],
    role: 'operator',
  }
  const observers = new Set<() => void>()

  /** 持久化并通知本页订阅者；返回非空字符串表示保存失败 */
  function persist(next: State): string {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  /** 始终以浏览器存储中的最新状态为准，覆盖另一个页面刚提交的改位 / 签发 */
  function latest(): State {
    return readState() ?? current
  }

  // 两个页面（同源标签页）同时操作时，通过 storage 事件同步对方提交
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== STORAGE_KEY) return
      const next = readState()
      if (next) {
        current = next
        for (const refresh of observers) refresh()
      }
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) {
      return persist({ ...latest(), role })
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item: Item = {
        ...source,
        name: source.name.trim(),
        group: source.group.trim(),
        values: { ...source.values },
        note: source.note ?? '',
      }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error

      const state = latest()
      const existing = item.id ? state.items.find(record => record.id === item.id) : undefined
      if (!item.id) {
        item.id = crypto.randomUUID()
        item.rev = 1
      } else if (existing) {
        // 只有几何字段变化才升版本；仅改备注 / 名称 / 分组保持指纹不变
        item.rev = geometryKey(existing) === geometryKey(item) ? (existing.rev ?? 1) : (existing.rev ?? 1) + 1
      } else {
        item.rev = 1
      }

      const items = existing
        ? state.items.map(record => record.id === item.id ? item : record)
        : [...state.items, item]
      return persist({ ...state, items })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const state = latest()
      return persist({ ...state, items: state.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const state = latest()
      const items = state.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return persist({ ...state, runs: [run, ...state.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    /** 复核员对某一份演算（某一坐标版本的摆位）给出本人确认 */
    confirm(runId: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后再确认摆位。'
      const state = latest()
      const run = state.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (!isRunCurrent(run, state.items)) {
        return '摆位坐标已更新，受影响的演算已失效，请重新演算后再确认。'
      }
      const confirmation: Confirmation = {
        id: crypto.randomUUID(),
        runId,
        by: 'reviewer',
        byLabel: REVIEWER_LABEL,
        at: new Date().toISOString(),
        fingerprint: run.fingerprint,
      }
      // 同一演算允许复核员重复确认（以最新确认版本为准）
      const confirmations = [confirmation, ...state.confirmations.filter(row => row.runId !== runId)]
      return persist({ ...state, confirmations })
    },
    /**
     * 签发：只接受「当前复核员本人确认过」且「确认版本与当前坐标仍一致」的摆位。
     * 提交瞬间重新读取存储，使另一页面的改位先落库时本次签发必然被拦下。
     */
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      const trimmed = note.trim()
      if (!trimmed) return '请填写交接说明。'

      const state = latest()
      const run = state.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (state.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'

      const confirmation = state.confirmations.find(row => row.runId === runId)
      if (!confirmation) {
        return '复核员尚未确认这份摆位，请先点击“确认摆位”，确认后再签发。'
      }
      if (confirmation.by !== 'reviewer') {
        return '只能由复核员本人确认并签发摆位。'
      }
      if (confirmation.fingerprint !== run.fingerprint) {
        return '确认的摆位版本与演算版本不一致，请重新确认后签发。'
      }
      if (!isRunCurrent(run, state.items)) {
        return '确认后座位或琴架坐标已更新，原演算失效；请重新演算、重新确认后再签发。'
      }

      // 按签发时刻的坐标与结论冻结凭证；此后改位 / 改备注都不影响这份旧凭证
      const coordinates: VoucherCoordinate[] = state.items
        .filter(item => run.inputIds.includes(item.id))
        .map(item => {
          const v = item.values
          return {
            id: item.id,
            name: item.name,
            group: item.group,
            kind: String(v.kind ?? ''),
            x: num(v.x),
            depth: num(v.depth),
            height: num(v.height),
            width: num(v.width),
            note: item.note ?? '',
          }
        })

      const signedAt = new Date().toISOString()
      const voucher: Voucher = {
        voucherId: crypto.randomUUID(),
        runId,
        scenario: run.scenario,
        runAt: run.at,
        signedAt,
        note: trimmed,
        fingerprint: run.fingerprint,
        reviewer: confirmation.byLabel,
        confirmedAt: confirmation.at,
        coordinates,
        parameters: { ...run.parameters },
        gesture: run.result.gesture ?? null,
        result: run.result,
      }
      const handoff: Handoff = {
        runId,
        at: signedAt,
        note: trimmed,
        confirmId: confirmation.id,
        confirmedBy: confirmation.byLabel,
        confirmedAt: confirmation.at,
        voucher,
      }
      return persist({ ...state, handoffs: [handoff, ...state.handoffs] })
    },
  }
}

export const workspace = createWorkspace()
