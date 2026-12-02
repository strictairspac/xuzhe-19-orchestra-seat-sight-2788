<script setup lang="ts">
import type { GestureReport, GestureBlock } from '../core/types'
import { formatPercent } from '../domain/gesture'

defineProps<{ report: GestureReport }>()

function blockStyle(block: GestureBlock) {
  return {
    left: block.start * 100 + '%',
    width: Math.max(0.6, (block.end - block.start) * 100) + '%',
  }
}
</script>

<template>
  <section class="gesture-panel" data-testid="gesture-panel" aria-label="各座位看不见的手势区间">
    <h2>领奏手势 · 各座位看不见的区间</h2>
    <p class="gesture-intro">
      录入手势起止点：起点（腰间 x {{ report.start.x.toFixed(2) }}m / 高 {{ report.start.height.toFixed(2) }}m）
      → 终点（肩上 x {{ report.end.x.toFixed(2) }}m / 高 {{ report.end.height.toFixed(2) }}m）。
      进度 t 从 0（起点）到 1（终点），沿视线在琴架深度插值，命中横向半宽且低于顶边加
      {{ report.clearanceCm.toFixed(0) }}cm 余量即判遮挡，同座位多架区间已合并。
    </p>
    <div class="gesture-legend" aria-hidden="true">
      <span><i class="legend-swatch visible"></i>可见</span>
      <span><i class="legend-swatch blocked"></i>看不见的区间</span>
      <span><i class="legend-dot"></i>手势起止点</span>
    </div>
    <ol class="gesture-seats">
      <li
        v-for="seat in report.seats"
        :key="seat.seatId"
        class="gesture-seat"
        :data-testid="'gesture-seat-' + seat.seatId"
        :data-tone="seat.tone"
      >
        <div class="gesture-seat-head">
          <h3>{{ seat.seatName }}</h3>
          <StatusPill :tone="seat.tone">{{ seat.status }}</StatusPill>
        </div>
        <div class="gesture-track" role="img" :aria-label="seat.seatName + ' 的手势遮挡区间轨道'">
          <span class="gesture-endpoint" style="left: 0%" title="手势起点（腰间）"></span>
          <span
            v-for="(block, index) in seat.blocks"
            :key="index"
            class="gesture-block"
            :style="blockStyle(block)"
            :data-testid="'gesture-block-' + seat.seatId + '-' + index"
            :title="block.detail"
          >
            <span class="gesture-block-label">{{ formatPercent(block.start) }}–{{ formatPercent(block.end) }}</span>
          </span>
          <span class="gesture-endpoint" style="left: 100%" title="手势终点（肩上）"></span>
        </div>
        <ul class="gesture-block-list">
          <li v-if="!seat.blocks.length" class="gesture-clear">整条手势线段对该座位均可见。</li>
          <li v-for="(block, index) in seat.blocks" :key="index" :data-testid="'gesture-interval-text-' + seat.seatId + '-' + index">
            <strong>看不见区间 {{ formatPercent(block.start) }}–{{ formatPercent(block.end) }}</strong>
            <span>（手势高度 {{ block.startHeight.toFixed(2) }}m → {{ block.endHeight.toFixed(2) }}m）</span>
            <p>首个遮挡琴架：{{ block.standName }}。{{ block.detail }}</p>
          </li>
        </ul>
      </li>
    </ol>
    <p v-if="!report.seats.length" class="empty">尚未入选演员座位，无法标出手势区间。</p>
  </section>
</template>
