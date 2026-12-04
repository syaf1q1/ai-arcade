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
  try { const r = await fn(); msg.value = r?.message || 'Saved.'; return r } catch (e: any) { error.value = retryText(e) } finally { busy.value = '' }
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
      <div><p class="eyebrow">Player profile</p><h1 class="game-title">Your account</h1></div>
    </header>
    <div class="profile panel raised">
      <span class="avatar" aria-hidden="true">{{ me?.username?.slice(0, 1).toUpperCase() }}</span>
      <dl>
        <div><dt class="meta">Username</dt><dd>{{ me?.username }}</dd></div>
        <div><dt class="meta">Game ID</dt><dd><code>{{ me?.game_id }}</code></dd></div>
        <div><dt class="meta">Email</dt><dd>{{ me?.email }}</dd></div>
      </dl>
    </div>
    <div aria-live="polite">
      <p v-if="msg" class="msg ok" role="status"><span aria-hidden="true">✓</span>{{ msg }}</p>
      <GameError v-if="error" :message="error" />
    </div>
    <div class="cols">
      <GamePanel title="Change username">
        <form class="stack" @submit.prevent="rename">
          <label class="field">New username <input v-model="f.username" pattern="[A-Za-z0-9_]{3,20}" maxlength="20" required></label>
          <label class="field">Current password <input v-model="f.current" type="password" autocomplete="current-password" required></label>
          <GameButton type="submit" :loading="busy === 'name'">Change username</GameButton>
        </form>
      </GamePanel>
      <GamePanel title="Change password">
        <form class="stack" @submit.prevent="repass">
          <label class="field">Current password <input v-model="f.current2" type="password" autocomplete="current-password" required></label>
          <label class="field">New password <input v-model="f.pw" type="password" autocomplete="new-password" minlength="10" required></label>
          <label class="field">Again <input v-model="f.again" type="password" autocomplete="new-password" required></label>
          <GameButton type="submit" :loading="busy === 'pw'">Change password</GameButton>
        </form>
      </GamePanel>
      <GamePanel title="Sessions">
        <p class="dim small">Signs this account out on every device, including this one.</p>
        <GameButton @click="logout(true)">Sign out everywhere</GameButton>
      </GamePanel>
      <GamePanel title="Delete account" class="danger-zone">
        <form class="stack" @submit.prevent="confirmDelete = true">
          <p class="dim small">Removes your account and every game result.</p>
          <label class="field">Current password <input v-model="f.current3" type="password" autocomplete="current-password" required></label>
          <GameButton type="submit" variant="danger" :loading="busy === 'del'">Delete my account</GameButton>
        </form>
      </GamePanel>
    </div>
    <ConfirmationDialog :open="confirmDelete" title="Delete your account?" confirm-label="Delete forever" tone="danger" :busy="busy === 'del'"
                        @confirm="remove" @cancel="confirmDelete = false">
      This deletes your account and every game result. It cannot be undone.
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
