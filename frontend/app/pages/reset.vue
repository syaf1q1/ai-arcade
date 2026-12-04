<script setup lang="ts">
// The token arrives in the URL fragment (never sent to a server), is read once and cleared at once.
const token = ref('')
const pw = ref('')
const again = ref('')
const msg = ref('')
const error = ref('')
const busy = ref(false)
onMounted(() => {
  const m = location.hash.match(/token=([A-Za-z0-9_-]{20,128})/)
  if (m) token.value = m[1]
  history.replaceState(null, '', location.pathname)
})
async function submit() {
  busy.value = true
  error.value = ''
  try {
    const r = await api<any>('/api/auth/reset', { method: 'POST', body: { token: token.value, password: pw.value, password_again: again.value } })
    msg.value = r.message
    token.value = pw.value = again.value = ''
  } catch (e: any) {
    error.value = retryText(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="auth">
    <div class="panel raised card">
      <p class="eyebrow">{{ $t('Account') }}</p>
      <h1>{{ $t('Choose a new password') }}</h1>
      <p v-if="msg" class="msg ok" role="status"><span aria-hidden="true">✓</span><span>{{ msg }} <NuxtLink to="/login">{{ $t('Sign in') }}</NuxtLink></span></p>
      <GameError v-else-if="!token" :message="$t('This page needs the link from your reset email.')" />
      <form v-else class="stack frm" @submit.prevent="submit">
        <label class="field">{{ $t('New password') }} <input v-model="pw" type="password" autocomplete="new-password" minlength="10" maxlength="256" required></label>
        <label class="field">{{ $t('Again') }} <input v-model="again" type="password" autocomplete="new-password" maxlength="256" required></label>
        <GameError v-if="error" :message="error" />
        <GameButton type="submit" variant="primary" size="lg" wide :loading="busy">{{ $t('Change password') }}</GameButton>
      </form>
    </div>
  </section>
</template>

<style scoped>
.auth { display: grid; place-items: center; min-height: calc(100vh - 220px); }
.card { width: min(460px, 100%); padding: var(--s6); }
.frm { gap: var(--s4); }
</style>
