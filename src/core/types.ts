export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string; rev?: number }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; gesture?: GestureReport }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'

/** 手势线段端点（舞台平面坐标：x 横向米数，depth 台口深度米数，height 高度米数） */
export type GestureEndpoint = { x: number; depth: number; height: number }

/** 单个座位在手势进度 t∈[0,1] 上被某琴架遮挡后合并出的区间 */
export type GestureBlock = {
  start: number
  end: number
  /** 区间两端对应的手势坐标（签发快照与导出使用） */
  startX: number
  startHeight: number
  endX: number
  endHeight: number
  /** 该区间的首个遮挡琴架（沿座位眼睛视线最近的琴架） */
  standId: string
  standName: string
  standDepth: number
  detail: string
}

export type SeatGesture = {
  seatId: string
  seatName: string
  blocks: GestureBlock[]
  /** 合并后不可见长度占手势线段的比例 */
  invisibleFraction: number
  startVisible: boolean
  endVisible: boolean
  /** 两头（起止点）都可见，仅中段被挡 */
  middleBlocked: boolean
  tone: Tone
  status: string
}

export type GestureReport = {
  depth: number
  start: GestureEndpoint
  end: GestureEndpoint
  clearanceCm: number
  seats: SeatGesture[]
  /** 全部座位的合并遮挡区间总数 */
  blockCount: number
  /** 两头可见但中段被挡的座位数 */
  middleBlockedSeats: number
}

/** 复核员对某一演算版本（摆位）的确认记录 */
export type Confirmation = {
  id: string
  runId: string
  by: Role
  byLabel: string
  at: string
  /** 确认时演算输入坐标的指纹，签发时必须与当前版本一致 */
  fingerprint: string
}

/** 签发时刻冻结的坐标与结论，旧凭证导出只读取它 */
export type VoucherCoordinate = {
  id: string
  name: string
  group: string
  kind: string
  x: number
  depth: number
  height: number
  width: number
  note: string
}

export type Voucher = {
  voucherId: string
  runId: string
  scenario: string
  runAt: string
  signedAt: string
  note: string
  fingerprint: string
  reviewer: string
  confirmedAt: string
  /** 签发时的座位 / 琴架坐标 */
  coordinates: VoucherCoordinate[]
  parameters: Parameters
  /** 签发时的手势区间结论 */
  gesture: GestureReport | null
  /** 签发时的完整演算结论 */
  result: Result
}

export type Handoff = {
  runId: string
  at: string
  note: string
  confirmId?: string
  confirmedBy?: string
  confirmedAt?: string
  /** 签发时冻结的凭证快照；旧凭证按此导出 */
  voucher?: Voucher
}

export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  /** 本轮入选记录 id */
  inputIds: string[]
  /** 入选记录坐标指纹 */
  fingerprint: string
  /** 演算时冻结的入选记录 */
  records: Item[]
  result: Result
}

export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  confirmations: Confirmation[]
  role: Role
}
