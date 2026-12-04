// Which game world the current route belongs to. Used by the layout and by overlays that are teleported
// to <body> (outside the themed shell) so they keep the world's colours and the reduced-motion setting.
export function useWorld() {
  const route = useRoute()
  const { reducedMotion } = useSettings()
  const world = computed<'lobby' | 'mystery' | 'kitchen' | 'quiz'>(() => {
    const p = route.path
    return p.startsWith('/games/mystery') ? 'mystery' : p.startsWith('/games/kitchen') ? 'kitchen' : p.startsWith('/games/quiz') ? 'quiz' : 'lobby'
  })
  const attrs = computed(() => ({ 'data-theme': world.value === 'lobby' ? undefined : world.value, 'data-motion': reducedMotion.value ? 'reduced' : undefined }))
  return { world, attrs }
}
