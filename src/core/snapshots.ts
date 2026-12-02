import { evaluate } from '../domain/analysis'
import { fingerprintItems } from './invalidation'
import type { Item, Parameters, Snapshot } from './types'

export function createSnapshot(items: Item[], values: Parameters, scenario: string): Snapshot {
  // 冻结入选记录，后续记录更新不会改写已有演算与凭证
  const records = items.map(item => structuredClone(item))
  const parameters = { ...values }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario,
    parameters,
    inputs: records.map(item => item.name + ' · ' + item.id),
    inputIds: records.map(item => item.id),
    fingerprint: fingerprintItems(records),
    records,
    result: evaluate(records, parameters),
  }
}
