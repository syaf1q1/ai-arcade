<script setup lang="ts">
const { me, logout } = useAuth()
const f = reactive({ username: '', current: '', current2: '', pw: '', again: '', current3: '' })
const msg = ref('')
const error = ref('')
const busy = ref('')
const confirmDelete = ref(false)
async function act(key: string, fn: () => Promise<any>) {
  msg.value = error.value = ''
  busy.value = key
  try { const r = await fn(); msg.value = tr(r?.message || 'Saved.'); return r } catch (e: any) { error.value = retryText(e) } finally { busy.value = '' }
}
const rename = () => act('name', async () => { me.value = await api('/api/account/username', { method: 'PATCH', body: { username: f.username, current_password: f.current } }); f.current = ''; return { message: 'Username changed.' } })
const repass = () => act('pw', async () => { const r = await api('/api/account/password', { method: 'PATCH', body: { current_password: f.current2, password: f.pw, password_again: f.again } }); f.current2 = f.pw = f.again = ''; return r })
async function remove() {
  const r = await act('del', () => api('/api/account', { method: 'DELETE', body: { current_password: f.current3 } }))
  confirmDelete.value = false
  if (r) { me.value = null; await navigateTo('/login') }
}
</script>

<template>
  <section class="acct">
    <header class="game-top">
      <div><p class="eyebrow">{{ $t('Player profile') }}</p><h1 class="game-title">{{ $t('Your account') }}</h1></div>
    </header>
    <div class="profile panel raised">
      <span class="avatar" aria-hidden="true">{{ me?.username?.slice(0, 1).toUpperCase() }}</span>
      <dl>
        <div><dt class="meta">{{ $t('Username') }}</dt><dd>{{ me?.username }}</dd></div>
        <div><dt class="meta">{{ $t('Game ID') }}</dt><dd><code>{{ me?.game_id }}</code></dd></div>
        <div><dt class="meta">{{ $t('Email') }}</dt><dd>{{ me?.email }}</dd></div>
      </dl>
    </div>
    <div aria-live="polite">
      <p v-if="msg" class="msg ok" role="status"><span aria-hidden="true">✓</span>{{ msg }}</p>
      <GameError v-if="error" :message="error" />
    </div>
    <div class="cols">
      <GamePanel :title="$t('Change username')">
        <form class="stack" @submit.prevent="rename">
          <label class="field">{{ $t('New username') }} <input v-model="f.username" pattern="[A-Za-z0-9_]{3,20}" maxlength="20" required></label>
          <label class="field">{{ $t('Current password') }} <input v-model="f.current" type="password" autocomplete="current-password" required></label>
          <GameButton type="submit" :loading="busy === 'name'">{{ $t('Change username') }}</GameButton>
        </form>
      </GamePanel>
      <GamePanel :title="$t('Change password')">
        <form class="stack" @submit.prevent="repass">
          <label class="field">{{ $t('Current password') }} <input v-model="f.current2" type="password" autocomplete="current-password" required></label>
          <label class="field">{{ $t('New password') }} <input v-model="f.pw" type="password" autocomplete="new-password" minlength="10" required></label>
          <label class="field">{{ $t('Again') }} <input v-model="f.again" type="password" autocomplete="new-password" required></label>
          <GameButton type="submit" :loading="busy === 'pw'">{{ $t('Change password') }}</GameButton>
        </form>
      </GamePanel>
      <GamePanel :title="$t('Sessions')">
        <p class="dim small">{{ $t('Signs this account out on every device, including this one.') }}</p>
        <GameButton @click="logout(true)">{{ $t('Sign out everywhere') }}</GameButton>
      </GamePanel>
      <GamePanel :title="$t('Delete account')" class="danger-zone">
        <form class="stack" @submit.prevent="confirmDelete = true">
          <p class="dim small">{{ $t('Removes your account and every game result.') }}</p>
          <label class="field">{{ $t('Current password') }} <input v-model="f.current3" type="password" autocomplete="current-password" required></label>
          <GameButton type="submit" variant="danger" :loading="busy === 'del'">{{ $t('Delete my account') }}</GameButton>
        </form>
      </GamePanel>
    </div>
    <ConfirmationDialog :open="confirmDelete" :title="$t('Delete your account?')" :confirm-label="$t('Delete forever')" tone="danger" :busy="busy === 'del'"
                        @confirm="remove" @cancel="confirmDelete = false">
      {{ $t('This deletes your account and every game result. It cannot be undone.') }}
    </ConfirmationDialog>
  </section>
</template>

<style scoped>
.profile { display: flex; align-items: center; gap: var(--s5); margin-bottom: var(--s5); flex-wrap: wrap; }
.avatar { width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; font: 700 2rem var(--font-display); background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 0 30px -6px var(--accent); }
dl { display: flex; gap: var(--s6); margin: 0; flex-wrap: wrap; }
dd { margin: 4px 0 0; font-weight: 600; overflow-wrap: anywhere; }
dd code { color: var(--accent-2); }
.cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s5); margin-top: var(--s5); }
.danger-zone { border-color: color-mix(in srgb, var(--bad) 45%, var(--border)); }
@media (max-width: 760px) { .cols { grid-template-columns: 1fr; } }
</style>
