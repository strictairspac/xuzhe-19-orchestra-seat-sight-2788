import type { Field, Scenario } from '../core/types'

/** 单点提示核对参数（演员眼睛到提示点的三维线段 + 偏角 / 余量） */
export const cueFields: Field[] = [
  { key: 'cueHeight', label: '提示点高度', type: 'number', unit: 'm', min: 0.5, max: 2.4 },
  { key: 'cueX', label: '提示点横向偏移', type: 'number', unit: 'm', min: -3, max: 3 },
  { key: 'angle', label: '最大建议偏角', type: 'number', unit: '°', min: 10, max: 85 },
  { key: 'clearance', label: '可见净空余量', type: 'number', unit: 'cm', min: 0, max: 35 },
]

/** 领奏手势起止点：起点在腰间、终点在肩上，各含横向与高度坐标 */
export const gestureFields: Field[] = [
  { key: 'gestureStartX', label: '起点横向偏移', type: 'number', unit: 'm', min: -3, max: 3, step: 0.01 },
  { key: 'gestureStartHeight', label: '起点高度·腰间', type: 'number', unit: 'm', min: 0.5, max: 2.2, step: 0.01 },
  { key: 'gestureEndX', label: '终点横向偏移', type: 'number', unit: 'm', min: -3, max: 3, step: 0.01 },
  { key: 'gestureEndHeight', label: '终点高度·肩上', type: 'number', unit: 'm', min: 0.5, max: 2.4, step: 0.01 },
]

/** 工作台全部演算参数，提交前统一校验 */
export const controls: Field[] = [...cueFields, ...gestureFields]

export const scenarios: Scenario[] = [
  {
    name: '常规应答',
    description: '领奏提示保持在肩上，留出 4 厘米余量；手势自肩侧小幅抬起。',
    values: {
      cueHeight: 1.65, cueX: 0, angle: 48, clearance: 4,
      gestureStartX: 0, gestureStartHeight: 1.42,
      gestureEndX: 0, gestureEndHeight: 1.72,
    },
  },
  {
    name: '低位手势',
    description: '试排终段的腰间提示抬到肩上，复核中提琴与第二小提琴两侧谱架。',
    values: {
      cueHeight: 0.92, cueX: 0, angle: 48, clearance: 4,
      gestureStartX: 0, gestureStartHeight: 0.92,
      gestureEndX: 0, gestureEndHeight: 1.65,
    },
  },
  {
    name: '领奏向左半步',
    description: '模拟提示点向左移动，并为竖谱夹保留 8 厘米余量。',
    values: {
      cueHeight: 1.37, cueX: -0.45, angle: 42, clearance: 8,
      gestureStartX: -0.45, gestureStartHeight: 1.02,
      gestureEndX: -0.45, gestureEndHeight: 1.58,
    },
  },
  {
    name: '手势弧扫·中段遮挡',
    description: '手势横向弧扫，两端都避开谱架，中段被前排琴架切出看不见的区间。',
    values: {
      cueHeight: 1.2, cueX: 0, angle: 48, clearance: 4,
      gestureStartX: -0.9, gestureStartHeight: 0.9,
      gestureEndX: 0.9, gestureEndHeight: 1.5,
    },
  },
]
