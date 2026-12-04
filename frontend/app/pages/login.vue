<script setup lang="ts">
const { login, register } = useAuth()
const { play } = useSfx()
const tab = ref<'login' | 'register' | 'forgot'>('login')
const form = reactive({ email: '', username: '', password: '', again: '' })
const busy = ref(false)
const error = ref('')
const notice = ref('')
const resetEmail = ref(true)
onMounted(async () => {
  try { resetEmail.value = (await api<any>('/api/health')).reset_email !== false } catch { /* keep the link */ }
})
watch(tab, () => { error.value = ''; notice.value = '' })

const pwHint = computed(() => {
  if (tab.value !== 'register' || !form.password) return ''
  if (form.password.length < 10) return tr('At least 10 characters — a short phrase works well.')
  if (form.again && form.again !== form.password) return tr('The two passwords do not match.')
  return ''
})

async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    if (tab.value === 'login') await login(form.email, form.password)
    else if (tab.value === 'register') await register(form.email, form.username, form.password, form.again)
    else {
      const r = await api<any>('/api/auth/forgot', { method: 'POST', body: { email: form.email } })
      notice.value = tr(r.message) + (r.email_enabled ? '' : tr(' (Password-reset email is switched off on this computer.)'))
      return
    }
    form.password = form.again = ''
    play('select')
    await navigateTo('/')
  } catch (e: any) {
    error.value = retryText(e)
    play('error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="auth">
    <div class="marquee" aria-hidden="true">
      <div class="mini"><SceneArt kind="mansion" /></div>
      <div class="mini"><SceneArt kind="kitchen" /></div>
      <div class="mini"><SceneArt kind="stage" /></div>
    </div>
    <div class="panel raised card">
      <p class="eyebrow">{{ $t('AI Arcade · After Hours') }}</p>
      <h1>{{ tab === 'forgot' ? $t('Reset your password') : $t('Welcome to the arcade') }}</h1>
      <p class="dim">{{ $t('Three AI games. One sign-in.') }}</p>
      <div v-if="tab !== 'forgot'" class="seg" role="tablist" :aria-label="$t('Account')">
        <button role="tab" type="button" :aria-selected="tab === 'login'" @click="tab = 'login'">{{ $t('Sign in') }}</button>
        <button role="tab" type="button" :aria-selected="tab === 'register'" @click="tab = 'register'">{{ $t('Create account') }}</button>
      </div>
      <form class="stack frm" @submit.prevent="submit">
        <label class="field">{{ $t('Email') }} <input v-model="form.email" type="email" autocomplete="email" required maxlength="254"></label>
        <label v-if="tab === 'register'" class="field">{{ $t('Username') }}
          <input v-model="form.username" autocomplete="username" required pattern="[A-Za-z0-9_]{3,20}" maxlength="20"
                 :title="$t('3-20 letters, numbers or underscores')">
        </label>
        <template v-if="tab !== 'forgot'">
          <label class="field">{{ $t('Password') }}
            <input v-model="form.password" type="password" :autocomplete="tab === 'login' ? 'current-password' : 'new-password'"
                   required maxlength="256" :minlength="tab === 'register' ? 10 : 1">
          </label>
          <label v-if="tab === 'register'" class="field">{{ $t('Password again') }}
            <input v-model="form.again" type="password" autocomplete="new-password" required maxlength="256">
          </label>
        </template>
        <p v-if="pwHint" class="msg info" role="status"><span aria-hidden="true">ℹ</span>{{ pwHint }}</p>
        <GameError v-if="error" :message="error" />
        <p v-if="notice" class="msg ok" role="status"><span aria-hidden="true">✓</span>{{ notice }}</p>
        <GameButton type="submit" variant="primary" size="lg" wide :loading="busy" :sound="null">
          {{ busy ? $t('Please wait…') : tab === 'login' ? $t('Enter the arcade') : tab === 'register' ? $t('Create account') : $t('Send reset link') }}
        </GameButton>
      </form>
      <button v-if="tab === 'login' && resetEmail" type="button" class="link" @click="tab = 'forgot'">{{ $t('Forgot your password?') }}</button>
      <p v-else-if="tab === 'login'" class="muted small foot">{{ $t('Password reset is off (no email is set up on this computer).') }}</p>
      <button v-else-if="tab === 'forgot'" type="button" class="link" @click="tab = 'login'">{{ $t('← Back to sign in') }}</button>
    </div>
  </section>
</template>

<style scoped>
.auth { position: relative; display: grid; place-items: center; min-height: calc(100vh - 220px); padding: var(--s5) 0; }
.card { position: relative; z-index: 1; width: min(460px, 100%); padding: var(--s6); }
.card h1 { margin-top: var(--s2); }
.seg { width: 100%; margin: var(--s3) 0 var(--s4); }
.seg button { flex: 1; }
.frm { gap: var(--s4); }
.link { margin-top: var(--s4); background: none; border: 0; padding: 8px 0; min-height: 44px; color: var(--accent-2); cursor: pointer; font-size: var(--fs-small); }
.link:hover { text-decoration: underline; }
.foot { margin-top: var(--s4); }
.marquee { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s5); align-items: center; opacity: .35; filter: blur(1px) saturate(.9); pointer-events: none; }
.mini { aspect-ratio: 16 / 10; border-radius: 18px; overflow: hidden; transform: perspective(900px) rotateY(18deg); box-shadow: var(--e5); }
.mini:nth-child(2) { transform: translateY(-30px) scale(.9); }
.mini:nth-child(3) { transform: perspective(900px) rotateY(-18deg); }
@media (max-width: 820px) { .marquee { display: none; } }
@media (max-width: 480px) { .card { padding: var(--s5) var(--s4); } }
</style>
