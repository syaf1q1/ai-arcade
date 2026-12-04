<script setup lang="ts">
// Original flat ingredient illustrations. Unknown (custom typed) items get a labelled jar.
const props = defineProps<{ name: string }>()
const n = computed(() => props.name.trim().toLowerCase())
const kind = computed(() => {
  const k = n.value
  const map: [RegExp, string][] = [
    [/eggplant|aubergine|brinjal/, 'eggplant'], [/egg/, 'egg'], [/tomato/, 'tomato'], [/onion|shallot/, 'onion'], [/lime|lemon/, 'lime'], [/potato/, 'potato'],
    [/cabbage|lettuce|spinach|kale|bok|greens/, 'leaf'], [/carrot/, 'carrot'], [/chil+i|pepper/, 'chili'],
    [/noodle|pasta|spaghetti/, 'noodles'], [/rice/, 'rice'], [/soy|sauce|vinegar|oil/, 'bottle'], [/coconut|milk|cream/, 'carton'],
    [/tofu|cheese|butter/, 'block'], [/chicken|beef|pork|meat|lamb/, 'meat'], [/anchov|fish|salmon|tuna|sardine/, 'fish'],
    [/prawn|shrimp/, 'prawn'], [/mushroom/, 'mushroom'], [/garlic|ginger/, 'garlic'], [/bread|flour/, 'bread'],
  ]
  return map.find(([r]) => r.test(k))?.[1] || 'jar'
})
</script>

<template>
  <svg class="ing" viewBox="0 0 64 64" aria-hidden="true">
    <ellipse cx="32" cy="58" rx="20" ry="4" fill="#000" opacity=".25" />
    <g v-if="kind === 'egg'"><ellipse cx="32" cy="34" rx="15" ry="19" fill="#fbf3e4" /><ellipse cx="27" cy="27" rx="4" ry="6" fill="#fff" /></g>
    <g v-else-if="kind === 'tomato'"><circle cx="32" cy="36" r="18" fill="#e5412f" /><path d="M24 20 l8 5 8 -5 -3 7 -5 -2 -5 2z" fill="#3f8f3a" /><ellipse cx="25" cy="31" rx="4" ry="6" fill="#fff" opacity=".3" /></g>
    <g v-else-if="kind === 'onion'"><path d="M32 14 C20 26 14 34 16 42 C18 52 46 52 48 42 C50 34 44 26 32 14Z" fill="#c9875a" /><path d="M32 18 V50 M24 26 Q22 40 28 50 M40 26 Q42 40 36 50" stroke="#a0603a" fill="none" /></g>
    <g v-else-if="kind === 'lime'"><ellipse cx="32" cy="36" rx="19" ry="16" fill="#7ac943" /><ellipse cx="25" cy="30" rx="5" ry="4" fill="#fff" opacity=".3" /></g>
    <g v-else-if="kind === 'potato'"><path d="M14 36 C12 22 30 18 42 22 C54 26 54 46 40 50 C26 54 16 48 14 36Z" fill="#c8a066" /><circle cx="26" cy="32" r="1.6" fill="#8a6a3a" /><circle cx="40" cy="40" r="1.6" fill="#8a6a3a" /></g>
    <g v-else-if="kind === 'leaf'"><path d="M32 54 C10 44 12 18 32 10 C52 18 54 44 32 54Z" fill="#5fae4b" /><path d="M32 54 V14 M32 30 L22 22 M32 38 L42 28 M32 44 L24 38" stroke="#d8f0c8" stroke-width="2" fill="none" /></g>
    <g v-else-if="kind === 'carrot'"><path d="M20 18 L46 44 C48 48 44 52 40 50 L16 24Z" fill="#f2862e" /><path d="M18 20 L10 8 M20 18 L18 6 M22 20 L28 8" stroke="#4c9a3a" stroke-width="3" stroke-linecap="round" /></g>
    <g v-else-if="kind === 'chili'"><path d="M18 22 C30 20 46 30 50 50 C38 42 22 38 18 22Z" fill="#d6262b" /><path d="M18 22 L12 14" stroke="#3f8f3a" stroke-width="4" stroke-linecap="round" /></g>
    <g v-else-if="kind === 'eggplant'"><path d="M26 18 C14 30 16 54 34 54 C50 54 50 36 38 24Z" fill="#5b2a7a" /><path d="M24 16 l6 6 8 -4 -2 8 -10 -2z" fill="#3f8f3a" /></g>
    <g v-else-if="kind === 'noodles'"><path d="M12 34 h40 a20 18 0 0 1 -40 0z" fill="#e8e1d4" /><path d="M16 34 q4 -16 8 0 q4 -16 8 0 q4 -16 8 0 q4 -16 8 0" stroke="#f3d27a" stroke-width="3" fill="none" /><path d="M40 10 L28 34 M46 12 L32 34" stroke="#8a5a2a" stroke-width="2.5" /></g>
    <g v-else-if="kind === 'rice'"><path d="M12 34 h40 a20 18 0 0 1 -40 0z" fill="#3b6ea8" /><ellipse cx="32" cy="32" rx="20" ry="9" fill="#fbfbf6" /><path d="M14 40 h36" stroke="#2a5080" stroke-width="2" /></g>
    <g v-else-if="kind === 'bottle'"><rect x="24" y="8" width="16" height="10" rx="2" fill="#c0392b" /><path d="M22 18 h20 v32 a6 6 0 0 1 -6 6 h-8 a6 6 0 0 1 -6 -6z" fill="#3a2214" /><rect x="24" y="30" width="16" height="12" fill="#f3e9c8" /></g>
    <g v-else-if="kind === 'carton'"><path d="M18 22 L32 12 L46 22 V54 H18Z" fill="#f4f4ef" /><path d="M18 22 H46" stroke="#ccc" /><circle cx="32" cy="38" r="8" fill="#8b5a2b" /><circle cx="32" cy="38" r="4" fill="#fff" /></g>
    <g v-else-if="kind === 'block'"><path d="M14 28 L32 20 L50 28 V44 L32 52 L14 44Z" fill="#f2ead2" /><path d="M14 28 L32 36 L50 28 M32 36 V52" stroke="#d8ccaa" fill="none" stroke-width="1.5" /></g>
    <g v-else-if="kind === 'meat'"><path d="M16 30 C16 18 40 14 48 26 C54 36 44 50 30 48 C20 46 16 40 16 30Z" fill="#e7a67a" /><path d="M44 44 L54 54" stroke="#f4efe6" stroke-width="5" stroke-linecap="round" /><circle cx="55" cy="55" r="4" fill="#f4efe6" /></g>
    <g v-else-if="kind === 'fish'"><path d="M10 34 C20 20 40 20 48 34 C40 48 20 48 10 34Z" fill="#9fb8c8" /><path d="M48 34 L58 24 V44Z" fill="#7f9aab" /><circle cx="20" cy="31" r="2" fill="#1b2a35" /></g>
    <g v-else-if="kind === 'prawn'"><path d="M44 18 C24 14 12 30 22 44 C28 50 38 48 40 42 C34 44 28 40 30 34 C32 26 40 24 46 26Z" fill="#f2784b" /><path d="M44 18 L56 12 M46 22 L58 20" stroke="#f2784b" stroke-width="2" /></g>
    <g v-else-if="kind === 'mushroom'"><path d="M12 32 C12 16 52 16 52 32Z" fill="#a0683e" /><rect x="26" y="32" width="12" height="18" rx="4" fill="#efe3cf" /><circle cx="24" cy="25" r="3" fill="#d9b48a" /><circle cx="38" cy="23" r="2" fill="#d9b48a" /></g>
    <g v-else-if="kind === 'garlic'"><path d="M32 12 C22 24 14 30 16 42 C18 52 46 52 48 42 C50 30 42 24 32 12Z" fill="#f6f0e2" /><path d="M32 16 V50 M24 28 Q22 42 28 50 M40 28 Q42 42 36 50" stroke="#d9cfb8" fill="none" /></g>
    <g v-else-if="kind === 'bread'"><path d="M10 34 C10 20 54 20 54 34 V48 H10Z" fill="#d79a52" /><path d="M20 28 l6 6 M30 26 l6 6 M40 28 l6 6" stroke="#a86b2a" stroke-width="2" /></g>
    <g v-else><rect x="18" y="14" width="28" height="8" rx="2" fill="#7a5a36" /><path d="M16 22 h32 v26 a6 6 0 0 1 -6 6 h-20 a6 6 0 0 1 -6 -6z" fill="#c8d8e0" fill-opacity=".5" stroke="#e8f0f4" /><rect x="20" y="30" width="24" height="14" rx="2" fill="#f3e9c8" />
      <text x="32" y="41" text-anchor="middle" font-size="10" font-weight="700" fill="#5a3a12" font-family="sans-serif">{{ name.slice(0, 2).toUpperCase() }}</text></g>
  </svg>
</template>

<style scoped>
.ing { width: 100%; height: 100%; }
</style>
