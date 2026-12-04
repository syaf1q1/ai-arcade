// UI convenience only: the gateway enforces sign-in on every request.
const PUBLIC = ['/login', '/reset']

export default defineNuxtRouteMiddleware(async (to) => {
  const { me, loaded, load } = useAuth()
  if (!loaded.value) await load()
  if (PUBLIC.includes(to.path)) {
    if (me.value && to.path === '/login') return navigateTo('/')
    return
  }
  if (!me.value) return navigateTo('/login')
})
