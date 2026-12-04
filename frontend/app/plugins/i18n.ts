// Makes tr() available in every template as $t().
import { tr } from '~/utils/i18n'
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.config.globalProperties.$t = tr
})
declare module 'vue' {
  interface ComponentCustomProperties { $t: typeof tr }
}
