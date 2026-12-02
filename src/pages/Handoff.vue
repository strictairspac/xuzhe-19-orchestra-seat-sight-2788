<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { isRunCurrent } from '../core/invalidation'
import type { Snapshot, Tone } from '../core/types'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const info = ref('')

const run = computed<Snapshot | undefined>(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const handoff = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const confirmation = computed(() => app.state.confirmations.find(item => item.runId === run.value?.id))
const current = computed(() => !!run.value && isRunCurrent(run.value, app.state.items))

function runState(row: Snapshot): { label: string; tone: Tone } {
  return isRunCurrent(row, app.state.items)
    ? { label: '坐标有效', tone: 'good' }
    : { label: '演算已失效', tone: 'warn' }
}

function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
  info.value = ''
}

function confirmPlacement() {
  if (!run.value) return
  const message = workspace.confirm(run.value.id)
  if (message) {
    error.value = message
    info.value = ''
  } else {
    error.value = ''
    info.value = '已记录复核员本人确认；签发提交时会再次校验该摆位仍与当前坐标一致。'
  }
}

function signPlacement() {
  if (!run.value) return
  const message = workspace.sign(run.value.id, note.value)
  if (message) {
    error.value = message
    info.value = ''
  } else {
    error.value = ''
    info.value = '凭证已签发：坐标与结论已按签发时刻冻结，可下载转交志愿者。'
    note.value = ''
  }
}

function downloadVoucher() {
  if (handoff.value) exportHandoff(handoff.value, run.value)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="复核员先确认摆位版本，再签发并导出按签发时刻冻结坐标与结论的交接凭证。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id"
            :data-testid="'run-choice-' + row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong>
            <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
            <StatusPill :tone="runState(row).tone">{{ runState(row).label }}</StatusPill>
          </button>
        </div></section>
        <section class="panel voucher-panel" data-testid="voucher-panel">
          <div class="actions">
            <h2>交接凭证</h2>
            <StatusPill v-if="handoff" tone="good" data-testid="handoff-status">已签发</StatusPill>
            <StatusPill v-else-if="!current" tone="warn" data-testid="handoff-status">演算已失效</StatusPill>
            <StatusPill v-else-if="confirmation" tone="good" data-testid="handoff-status">已确认·待签发</StatusPill>
            <StatusPill v-else tone="neutral" data-testid="handoff-status">待复核确认</StatusPill>
          </div>

          <div v-if="handoff" class="signed-voucher" data-testid="signed-voucher">
            <p class="signed-note">{{ handoff.note }}<br /><small>签发时间 {{ rowTime(handoff.at) }}</small></p>
            <dl class="voucher-meta">
              <div><dt>确认复核员</dt><dd>{{ handoff.confirmedBy ?? '复核员' }}<small v-if="handoff.confirmedAt"> · {{ rowTime(handoff.confirmedAt) }}</small></dd></div>
              <div><dt>冻结内容</dt><dd>{{ handoff.voucher?.coordinates.length ?? run.inputIds.length }} 个点位坐标 · {{ run.result.findings.length }} 条座位结论 · 手势区间 {{ handoff.voucher?.gesture?.blockCount ?? 0 }} 段</dd></div>
              <div><dt>导出规则</dt><dd>按签发时的坐标和结论导出，后续改位不改变本旧凭证。</dd></div>
            </dl>
            <div class="actions action-row">
              <AppButton primary data-testid="export-voucher" :disabled="app.state.role === 'reader'" @click="downloadVoucher">下载搭台交接凭证</AppButton>
            </div>
            <p v-if="app.state.role === 'reader'" class="feedback">访客无权导出签发凭证，请切换到录入员或复核员。</p>
          </div>

          <div v-else class="sign-flow">
            <p v-if="!current" class="stale-note" role="alert" data-testid="handoff-stale">
              这份演算引用的座位或琴架坐标已经更新，演算失效，不能签发旧版本摆位。
              <RouterLink class="app-link" to="/workbench">回到视线推演重新演算 →</RouterLink>
            </p>
            <div class="confirm-row">
              <AppButton data-testid="confirm-placement" :disabled="app.state.role !== 'reviewer' || !current" @click="confirmPlacement">确认摆位</AppButton>
              <span v-if="confirmation" class="confirmed-line" data-testid="confirmed-line">
                已由{{ confirmation.byLabel }}于 {{ rowTime(confirmation.at) }} 确认版本 {{ confirmation.fingerprint.slice(0, 8) }}
              </span>
              <span v-else class="muted">复核员核对交叉点与遮挡区间后，先确认本人核对过的摆位版本。</span>
            </div>
            <label class="field"><span>交接说明</span>
              <textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" data-testid="sign-note" placeholder="例如：中提琴与第二小提琴侧位已按新坐标摆好，前排谱架顶边已核对。" />
            </label>
            <div class="actions action-row">
              <AppButton primary data-testid="sign-placement" :disabled="app.state.role !== 'reviewer'" @click="signPlacement">签发摆位</AppButton>
              <small class="muted">并发改位时，只签发本人已确认且仍与当前坐标一致的摆位。</small>
            </div>
            <p v-if="error" class="feedback" role="alert" data-testid="sign-error">{{ error }}</p>
            <p v-if="info" class="success-note" role="status" data-testid="sign-info">{{ info }}</p>
            <p v-if="app.state.role !== 'reviewer'" class="feedback">请切换到复核员身份后确认并签发。</p>
          </div>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
