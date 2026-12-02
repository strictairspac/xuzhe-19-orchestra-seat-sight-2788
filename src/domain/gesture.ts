import type { GestureBlock, GestureReport, Item, Parameters, SeatGesture } from '../core/types'
import { num } from '../core/invalidation'

/** 领奏位于原点附近，手势两端的台口深度固定为 0.5m（与单点提示模型一致） */
export const GESTURE_DEPTH = 0.5

export const GESTURE_DEFAULTS = {
  gestureStartX: 0,
  gestureStartHeight: 0.92,
  gestureEndX: 0,
  gestureEndHeight: 1.65,
  clearance: 4,
}

export function gestureValues(parameters: Parameters) {
  return {
    startX: num(parameters.gestureStartX, GESTURE_DEFAULTS.gestureStartX),
    startHeight: num(parameters.gestureStartHeight, GESTURE_DEFAULTS.gestureStartHeight),
    endX: num(parameters.gestureEndX, GESTURE_DEFAULTS.gestureEndX),
    endHeight: num(parameters.gestureEndHeight, GESTURE_DEFAULTS.gestureEndHeight),
    clearanceCm: num(parameters.clearance, GESTURE_DEFAULTS.clearance),
  }
}

type Point3 = { id: string; name: string; x: number; depth: number; height: number; width: number }

function toPoint(item: Item): Point3 {
  const v = item.values
  return {
    id: item.id,
    name: item.name,
    x: num(v.x),
    depth: num(v.depth),
    height: num(v.height),
    width: num(v.width),
  }
}

const EPS = 1e-9
const MERGE_EPS = 1e-6

/**
 * 求线性函数 v(t) = v0 + slope*t 在 [0,1] 内满足 lo <= v(t) <= hi 的 t 区间。
 * lo/hi 允许 ±Infinity（用于高度半空间判断）。
 */
function linearInterval(v0: number, slope: number, lo: number, hi: number): [number, number] | null {
  let low = lo
  let high = hi
  if (low > high) [low, high] = [high, low]
  if (Math.abs(slope) < EPS) {
    return v0 >= low - EPS && v0 <= high + EPS ? [0, 1] : null
  }
  let a = (low - v0) / slope
  let b = (high - v0) / slope
  if (a > b) [a, b] = [b, a]
  const start = Math.max(0, a)
  const end = Math.min(1, b)
  if (end < start - MERGE_EPS) return null
  return [Math.min(1, Math.max(0, start)), Math.min(1, Math.max(0, end))]
}

type RawBlock = {
  start: number
  end: number
  stand: Point3
  heightAt: (t: number) => number
}

/**
 * 计算每个座位沿手势线段被琴架遮挡的区间。
 *
 * 对座位眼睛 E 与手势点 G(t) 的连线，在琴架深度 dS 处插值：
 *   r = (dS - dG) / (dE - dG)
 *   X(t) = (1-r)·Gx(t) + r·Ex
 *   H(t) = (1-r)·Gh(t) + r·Eh
 * 同时命中琴架横向半宽 [Sx-w, Sx+w] 且交点低于「顶边 + 净空余量」时判遮挡。
 * 两个线性条件各自给出 t 区间，交集即该琴架的遮挡区间；多架结果再取并集。
 */
export function computeGesture(items: Item[], parameters: Parameters): GestureReport {
  const g = gestureValues(parameters)
  const start = { x: g.startX, depth: GESTURE_DEPTH, height: g.startHeight }
  const end = { x: g.endX, depth: GESTURE_DEPTH, height: g.endHeight }
  const clearanceM = g.clearanceCm / 100
  const stands = items.filter(item => item.values.kind === '琴架').map(toPoint)
  const seats = items.filter(item => item.values.kind === '演员').map(toPoint)

  const seatReports: SeatGesture[] = seats.map(seat => {
    const raw: RawBlock[] = []

    for (const stand of stands) {
      // 琴架必须位于座位眼睛与领奏手势之间
      if (stand.depth <= start.depth + EPS || stand.depth >= seat.depth - EPS) continue

      const r = (stand.depth - start.depth) / (seat.depth - start.depth)
      const mix = 1 - r

      // 琴架平面处的横向交点关于 t 线性
      const x0 = mix * start.x + r * seat.x
      const xSlope = mix * (end.x - start.x)
      const xRange = linearInterval(x0, xSlope, stand.x - stand.width, stand.x + stand.width)
      if (!xRange) continue

      // 琴架平面处的高度交点关于 t 线性；遮挡要求交点低于顶边加余量
      const h0 = mix * start.height + r * seat.height
      const hSlope = mix * (end.height - start.height)
      const hRange = linearInterval(h0, hSlope, -Infinity, stand.height + clearanceM)
      if (!hRange) continue

      const lo = Math.max(xRange[0], hRange[0])
      const hi = Math.min(xRange[1], hRange[1])
      if (hi - lo <= MERGE_EPS) continue

      raw.push({
        start: lo,
        end: hi,
        stand,
        heightAt: (t: number) => h0 + hSlope * t,
      })
    }

    // 合并同一座位的多架遮挡区间（并集），并为每段归因首个遮挡琴架
    raw.sort((a, b) => a.start - b.start || b.end - a.end)
    const blocks: GestureBlock[] = []
    let group: { start: number; end: number; contributors: RawBlock[] } | null = null

    const finalize = (current: NonNullable<typeof group>): GestureBlock => {
      // 沿座位视线从眼睛向手势看，深度最大（离座位最近）的琴架是首个遮挡琴架
      const first = [...current.contributors].sort(
        (a, b) => b.stand.depth - a.stand.depth || a.stand.id.localeCompare(b.stand.id),
      )[0]
      const mid = (current.start + current.end) / 2
      const hMid = first.heightAt(mid)
      const gapCm = (hMid - first.stand.height) * 100
      const at = (t: number) => ({
        x: start.x + t * (end.x - start.x),
        height: start.height + t * (end.height - start.height),
      })
      const a = at(current.start)
      const b = at(current.end)
      return {
        start: current.start,
        end: current.end,
        startX: a.x,
        startHeight: a.height,
        endX: b.x,
        endHeight: b.height,
        standId: first.stand.id,
        standName: first.stand.name,
        standDepth: first.stand.depth,
        detail: `${first.stand.name}（深 ${first.stand.depth.toFixed(2)}m、顶边 ${first.stand.height.toFixed(2)}m）在进度 ${(mid * 100).toFixed(0)}% 处交点高 ${hMid.toFixed(2)}m，净空约 ${gapCm.toFixed(1)}cm（要求 ≥ ${g.clearanceCm.toFixed(0)}cm）`,
      }
    }

    for (const segment of raw) {
      if (!group || segment.start > group.end + MERGE_EPS) {
        if (group) blocks.push(finalize(group))
        group = { start: segment.start, end: segment.end, contributors: [segment] }
      } else {
        group.end = Math.max(group.end, segment.end)
        group.contributors.push(segment)
      }
    }
    if (group) blocks.push(finalize(group))

    const invisibleFraction = blocks.reduce((sum, block) => sum + (block.end - block.start), 0)
    const startVisible = !blocks.some(block => block.start <= EPS)
    const endVisible = !blocks.some(block => block.end >= 1 - EPS)
    const middleBlocked = startVisible && endVisible && blocks.some(block => block.start > EPS && block.end < 1 - EPS)

    let status = '手势全程可见'
    let tone: SeatGesture['tone'] = 'good'
    if (blocks.length) {
      if (invisibleFraction >= 1 - EPS) {
        status = '手势全程被遮挡'
        tone = 'warn'
      } else if (middleBlocked) {
        status = '两头可见·中段遮挡'
        tone = 'warn'
      } else if (!startVisible || !endVisible) {
        status = '起止端存在遮挡'
        tone = 'warn'
      } else {
        status = '部分区间遮挡'
        tone = 'warn'
      }
    }

    return {
      seatId: seat.id,
      seatName: seat.name,
      blocks,
      invisibleFraction: Math.min(1, invisibleFraction),
      startVisible,
      endVisible,
      middleBlocked,
      tone,
      status,
    }
  })

  return {
    depth: GESTURE_DEPTH,
    start,
    end,
    clearanceCm: g.clearanceCm,
    seats: seatReports,
    blockCount: seatReports.reduce((sum, seat) => sum + seat.blocks.length, 0),
    middleBlockedSeats: seatReports.filter(seat => seat.middleBlocked).length,
  }
}

export function formatPercent(t: number): string {
  return Math.round(t * 100) + '%'
}
