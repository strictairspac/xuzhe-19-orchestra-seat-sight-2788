<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { cueFields, gestureFields, scenarios } from '../domain/controls'
import { isRunCurrent } from '../core/invalidation'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
// 回到工作台时恢复最近一次演算使用的方案、参数与入选集合，
// 使“受影响演算失效后重新演算”仍按同一方案对新坐标计算。
const latestRun = app.state.runs[0]
const restoredIndex = Math.max(0, scenarios.findIndex(scenario => scenario.name === latestRun?.scenario))
const scenarioIndex = ref(restoredIndex)
const values = ref({ ...scenarios[restoredIndex].values, ...(latestRun?.parameters ?? {}) })
const excluded = ref<string[]>(
  latestRun
    ? app.state.items.filter(item => !latestRun.inputIds.includes(item.id)).map(item => item.id)
    : [],
)
const error = ref('')
const run = computed(() => app.state.runs[0])
const runStale = computed(() => !!run.value && !isRunCurrent(run.value, app.state.items))

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="录制领奏手势起止点，选择方案与入选记录，生成可以复核的视线推演。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <h3 class="form-subhead">单点提示核对</h3>
        <div class="form-grid compact">
          <FieldInput v-for="field in cueFields" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <h3 class="form-subhead" id="gesture-recorder">领奏手势起止点</h3>
        <p class="field-hint">起点为腰间、终点为肩上；工作台沿整段手势标出每个座位看不见的区间。</p>
        <div class="form-grid compact">
          <FieldInput v-for="field in gestureFields" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>入选记录（座位 / 琴架）</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}<small class="muted"> · {{ item.group }}</small></label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'" data-testid="run-calculate">{{ meta.action }}</AppButton>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert" data-testid="workbench-error">{{ error }}</p>
      </form>
      <div class="result-stack">
        <section v-if="run && runStale" class="panel stale-banner" data-testid="run-stale-banner" role="status">
          <div class="actions"><StatusPill tone="warn">演算已失效</StatusPill><h2 class="stale-title">入选的座位或琴架坐标已更新</h2></div>
          <p>受影响的演算已标记失效，结论仍保留在历史中。请按当前坐标重新演算；仅修改备注不会使演算失效，也不影响照常签发。</p>
          <div class="actions">
            <AppButton primary type="button" data-testid="recompute-button" @click="submit">按当前数据重新演算</AppButton>
            <RouterLink class="app-link" to="/records">去修改座位与琴架</RouterLink>
          </div>
        </section>
        <ResultPanel v-if="run" :result="run.result" />
        <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
      </div>
    </div>
  </main>
</template>
