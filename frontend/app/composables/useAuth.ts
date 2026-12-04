export interface Me { username: string; game_id: string; email: string; created_at?: string }

export function useAuth() {
  const me = useState<Me | null>('me', () => null)
  const loaded = useState<boolean>('me-loaded', () => false)

  async function load() {
    try {
      me.value = await api<Me>('/api/me')
    } catch {
      me.value = null
    } finally {
      loaded.value = true
    }
    return me.value
  }
  async function login(email: string, password: string) {
    me.value = await api<Me>('/api/auth/login', { method: 'POST', body: { email, password } })
    loaded.value = true
  }
  async function register(email: string, username: string, password: string, password_again: string) {
    me.value = await api<Me>('/api/auth/register', { method: 'POST', body: { email, username, password, password_again } })
    loaded.value = true
  }
  async function logout(everywhere = false) {
    try {
      await api(everywhere ? '/api/auth/logout-everywhere' : '/api/auth/logout', { method: 'POST' })
    } finally {
      me.value = null
      await navigateTo('/login')
    }
  }
  return { me, loaded, load, login, register, logout }
}
