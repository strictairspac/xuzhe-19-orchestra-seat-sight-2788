import type { Finding, Item, Parameters, Result } from '../core/types'
import { computeGesture, formatPercent } from './gesture'

function point(item: Item) {
  return {
    item, x: Number(item.values.x), depth: Number(item.values.depth),
    height: Number(item.values.height), width: Number(item.values.width),
  }
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const cueDepth = 0.5
  const cueX = Number(parameters.cueX)
  const cueHeight = Number(parameters.cueHeight)
  const minClearance = Number(parameters.clearance)
  const maxAngle = Number(parameters.angle)
  const stands = items.filter(item => item.values.kind === '琴架').map(point)
  const seats = items.filter(item => item.values.kind === '演员').map(point)
  const gesture = computeGesture(items, parameters)
  const gestureBySeat = new Map(gesture.seats.map(seat => [seat.seatId, seat]))

  const seen = seats.map(seat => {
    const angle = Math.atan2(Math.abs(seat.x - cueX), Math.max(.01, seat.depth - cueDepth)) * 180 / Math.PI
    const crossings = stands.flatMap(stand => {
      if (stand.depth <= cueDepth || stand.depth >= seat.depth) return []
      const ratio = (stand.depth - cueDepth) / (seat.depth - cueDepth)
      const xAtStand = cueX + ratio * (seat.x - cueX)
      if (Math.abs(xAtStand - stand.x) > stand.width) return []
      const gap = (cueHeight + ratio * (seat.height - cueHeight) - stand.height) * 100
      return [{ stand, gap }]
    }).sort((a, b) => a.gap - b.gap)
    const nearest = crossings[0]
    const blocked = nearest && nearest.gap < minClearance
    const wrongAngle = angle > maxAngle || seat.depth <= cueDepth

    const seatGesture = gestureBySeat.get(seat.item.id)
    const gestureClause = seatGesture && seatGesture.blocks.length
      ? '；手势看不见区间 ' + seatGesture.blocks
        .map(block => formatPercent(block.start) + '–' + formatPercent(block.end) + '（' + block.standName + '）')
        .join('、')
      : ''

    const warnings = [
      blocked ? nearest.stand.item.name + '净空 ' + nearest.gap.toFixed(1) + ' cm' : '',
      wrongAngle ? '偏角或纵深超出建议' : '',
      seatGesture && seatGesture.blocks.length ? seatGesture.status : '',
    ].filter(Boolean)

    const baseDetail = warnings.length
      ? warnings.join('，')
      : nearest ? nearest.stand.item.name + '上方通过' : '视线未穿过琴架横向范围'

    const finding: Finding = {
      id: seat.item.id, title: seat.item.name,
      detail: baseDetail + gestureClause,
      value: warnings.length ? '需调整' : '清晰',
      tone: warnings.length ? 'warn' : 'good',
    }
    return { angle, finding, seat }
  })
  const count = seen.filter(row => row.finding.tone === 'warn').length
  return {
    headline: !seats.length ? '没有演员座位' : count ? count + ' 个座位需调整' : '所有入选座位视线清晰',
    summary: '以领奏提示点与手势起止线段为起点，分别检查演员眼高连线和琴架交点；手势沿进度 t 逐段标出各座位看不见的区间，横向偏角用于补充判断。',
    metrics: [
      { label: '演员座位', value: String(seats.length), detail: '纳入本轮检查' },
      { label: '琴架点位', value: String(stands.length), detail: '按纵深检查交点' },
      { label: '待调整', value: String(count), detail: '净空、偏角或手势区间未过线' },
      { label: '手势遮挡区间', value: String(gesture.blockCount), detail: '各座位合并后的不可见段数' },
      { label: '中段遮挡座位', value: String(gesture.middleBlockedSeats), detail: '起止点可见、中途被琴架挡住' },
    ],
    findings: seen.map(row => row.finding),
    plot: { title: '各座位相对提示点的偏角', unit: '°', variant: 'range', marks: seen.map(row => ({ label: row.seat.item.name, value: row.angle, limit: maxAngle })) },
    gesture,
  }
}
