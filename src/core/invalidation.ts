import type { InputValue, Item, Snapshot } from './types'

/** 把表单值安全转成有限数值，缺失或非法时回退 */
export function num(value: InputValue | undefined, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function round6(value: number): string {
  return String(Math.round(value * 1e6) / 1e6)
}

/**
 * 单条记录的几何指纹：只包含参与视线演算的字段。
 * 名称、分组、备注的修改不改变指纹，因此“改备注照常签发”。
 */
export function geometryKey(item: Item): string {
  const v = item.values
  return [
    item.id,
    String(v.kind ?? ''),
    round6(num(v.x)),
    round6(num(v.depth)),
    round6(num(v.height)),
    round6(num(v.width)),
  ].join('|')
}

/** 一组记录的坐标指纹（与顺序无关，按 id 排序） */
export function fingerprintItems(items: Item[]): string {
  return items.map(geometryKey).sort().join(';;')
}

export function runFingerprint(run: Snapshot): string {
  return run.fingerprint || fingerprintItems(run.records ?? [])
}

/**
 * 演算是否仍对应当前记录数据：
 * 冻结的每条入选记录都必须仍存在且几何字段一致。
 * 仅备注 / 名称变化不会使演算失效。
 */
export function isRunCurrent(run: Snapshot, items: Item[]): boolean {
  const frozen = run.records ?? []
  if (!frozen.length) return false
  const currentById = new Map(items.map(item => [item.id, item]))
  for (const record of frozen) {
    const current = currentById.get(record.id)
    if (!current) return false
    if (geometryKey(current) !== geometryKey(record)) return false
  }
  return true
}

/** 找出被某条记录更新影响的演算（仍可用于批量失效提示） */
export function affectedRuns(runs: Snapshot[], items: Item[]): Snapshot[] {
  return runs.filter(run => !isRunCurrent(run, items))
}
