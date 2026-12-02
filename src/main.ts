import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { installLibrary } from './library'
import Shell from './Shell.vue'
import router from './router'
import { workspace } from './store'
import { applyTheme } from './core/theme'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/600.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/results.css'

applyTheme()
const app = createApp(Shell).use(createPinia()).use(router)
installLibrary(app)
app.mount('#app')

// 离线演示与自动化复核可通过该句柄检查同一套工作台状态
;(globalThis as unknown as { __orchestraWorkspace?: unknown }).__orchestraWorkspace = workspace
