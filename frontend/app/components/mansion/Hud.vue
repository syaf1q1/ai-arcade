<script setup lang="ts">
// Minimal cinematic HUD: objective + room top-left, case status top-right, prompt in the centre,
// subtitles at the bottom, and an always-available "Nearby" list for keyboard and screen-reader players.
import type { Target } from '~/game/mansion/engine'
defineProps<{ game: any; objective: string; room: string; prompt: Target | null; nearby: Target[]; subtitle: { who: string; text: string } | null; locked: boolean; touch: boolean; busy: boolean }>()
const emit = defineEmits<{ use: [Target]; open: ['notebook' | 'map' | 'pause' | 'deduce'] }>()
const help = useHowTo()
const verb = (t: Target) => tr(t.kind === 'suspect' ? 'Question' : t.kind === 'door' ? 'Use' : t.kind === 'files' ? 'Read' : t.examined ? 'Look again at' : 'Examine')
</script>

<template>
  <div class="hud">
    <div class="tl">
      <p class="obj">{{ objective }}</p>
      <p class="room">{{ $t(room) }}</p>
    </div>
    <div class="tr">
      <span class="stat" :class="{ warn: game.questions_left <= 3 }" :title="$t('Questions left')"><b>{{ game.questions_left }}</b>{{ $t('/{0} questions', [(game.limits.max_questions)]) }}</span>
      <span class="stat"><b>{{ game.clues.length }}</b>{{ $t('/6 evidence') }}</span>
      <span class="stat">{{ { playing: $t('Case open'), confirming: $t('Accusing'), won: $t('Solved'), lost: $t('Unsolved') }[game.status as string] }}</span>
      <button type="button" class="hb" @click="emit('open', 'notebook')">{{ $t('Notebook') }} <kbd>{{ $t('Tab') }}</kbd></button>
      <button type="button" class="hb" @click="emit('open', 'map')">{{ $t('Map') }} <kbd>M</kbd></button>
      <button type="button" class="hb" :aria-label="$t('How to play')" :title="$t('How to play')" @click="help.show()">?</button>
      <button type="button" class="hb" :aria-label="$t('Pause menu')" @click="emit('open', 'pause')">☰ <kbd>{{ $t('Esc') }}</kbd></button>
    </div>

    <div class="cross" :class="{ on: !!prompt }" aria-hidden="true" />
    <p v-if="prompt" class="prompt" role="status">
      <kbd>{{ touch ? $t('Tap') : 'E' }}</kbd> {{ verb(prompt) }} <b>{{ $t(prompt.label) }}</b>
      <span v-if="prompt.examined" class="seen">{{ $t('examined') }}</span>
    </p>
    <p v-else-if="!locked && !touch" class="clickhint">{{ $t('Click the view to look around · or drag') }}</p>
    <p v-if="locked && !touch && game.status === 'playing'" class="lockhint"><kbd>{{ $t('Esc') }}</kbd> {{ $t('menu · notebook · accusation') }}</p>

    <p v-if="busy" class="busy" role="status"><span class="dot" />{{ $t('Working…') }}</p>

    <div v-if="subtitle" class="subs" aria-live="polite">
      <b v-if="subtitle.who">{{ subtitle.who }}:</b> {{ subtitle.text }}
    </div>

    <nav v-if="nearby.length" class="near" :aria-label="$t('Nearby')">
      <p class="nt">{{ $t('Nearby') }}</p>
      <button v-for="n in nearby" :key="n.kind + n.id" type="button" class="ni" @click="emit('use', n)">
        <span class="ic" aria-hidden="true">{{ n.kind === 'suspect' ? '◉' : n.kind === 'door' ? '⌂' : n.kind === 'files' ? '▤' : n.examined ? '✓' : '◇' }}</span>
        {{ verb(n) }} {{ $t(n.label) }}
      </button>
    </nav>

    <button v-if="game.status === 'playing'" type="button" class="accuse" @click="emit('open', 'deduce')">{{ $t('⚖ Make accusation') }}</button>
  </div>
</template>

<style scoped>
.hud { position: absolute; inset: 0; pointer-events: none; font-family: var(--font-ui); }
.hud button { pointer-events: auto; }
.tl { position: absolute; top: 16px; left: 20px; text-shadow: 0 1px 8px #000; }
.obj { margin: 0; font: 600 var(--fs-meta) var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--m-gold); }
.room { margin: 2px 0 0; font: 1.4rem var(--m-serif); color: var(--m-paper); }
.tr { position: absolute; top: 14px; right: 16px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; max-width: 70vw; }
.stat { font: 500 var(--fs-meta) var(--font-mono); color: #d8ccb4; background: rgb(8 13 25 / .55); border: 1px solid rgb(198 161 91 / .25); padding: 5px 10px; border-radius: 999px; }
.stat b { color: var(--m-candle); font-size: 13px; }
.stat.warn b { color: #ff9a7a; }
.hb { font: 600 12px var(--font-ui); color: var(--m-paper); background: rgb(8 13 25 / .6); border: 1px solid rgb(198 161 91 / .35); padding: 6px 10px; border-radius: 8px; cursor: pointer; min-height: 34px; }
.hb:hover, .hb:focus-visible { border-color: var(--m-candle); }
kbd { font: 500 10px var(--font-mono); padding: 1px 5px; border-radius: 4px; border: 1px solid rgb(237 230 214 / .35); margin-left: 4px; opacity: .8; }
.cross { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; background: rgb(237 230 214 / .55); box-shadow: 0 0 4px #000; transition: all var(--t-micro); }
.cross.on { width: 14px; height: 14px; margin: -7px 0 0 -7px; background: transparent; border: 2px solid var(--m-candle); }
.prompt { position: absolute; left: 50%; top: calc(50% + 26px); transform: translateX(-50%); margin: 0; white-space: nowrap; font: 500 var(--fs-small) var(--font-ui); color: var(--m-paper); background: rgb(8 13 25 / .7); border: 1px solid rgb(198 161 91 / .4); padding: 6px 12px; border-radius: 8px; }
.prompt kbd { margin: 0 6px 0 0; color: var(--m-candle); border-color: var(--m-gold); }
.seen { margin-left: 6px; font: 500 10px var(--font-mono); color: #9fd6a8; }
.clickhint { position: absolute; left: 50%; top: calc(50% + 26px); transform: translateX(-50%); margin: 0; font: 500 11px var(--font-mono); color: rgb(237 230 214 / .55); }
.lockhint { position: absolute; right: 16px; bottom: 72px; margin: 0; font: 500 11px var(--font-mono); color: rgb(237 230 214 / .6); text-shadow: 0 1px 6px #000; }
.busy { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); margin: 0; font: 500 12px var(--font-mono); color: var(--m-candle); display: flex; gap: 6px; align-items: center; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--m-candle); animation: pulse 1s infinite; }
.subs { position: absolute; left: 50%; bottom: 28px; transform: translateX(-50%); max-width: min(820px, 86vw); text-align: center; font: 1.05rem/1.45 var(--m-serif); color: #fff; background: rgb(0 0 0 / .62); padding: 10px 18px; border-radius: 6px; }
.subs b { color: var(--m-candle); font-weight: 600; }
.near { position: absolute; left: 16px; bottom: 20px; display: flex; flex-direction: column; gap: 4px; max-width: 280px; }
.nt { margin: 0 0 2px; font: 600 10px var(--font-mono); letter-spacing: .18em; text-transform: uppercase; color: rgb(198 161 91 / .8); }
.ni { text-align: left; font: 500 12px var(--font-ui); color: var(--m-paper); background: rgb(8 13 25 / .55); border: 1px solid rgb(237 230 214 / .14); padding: 6px 10px; border-radius: 6px; cursor: pointer; min-height: 32px; }
.ni:hover, .ni:focus-visible { border-color: var(--m-gold); background: rgb(53 34 25 / .85); }
.ic { color: var(--m-gold); margin-right: 6px; }
.accuse { position: absolute; right: 16px; bottom: 20px; font: 600 var(--fs-small) var(--font-ui); color: #fff; background: linear-gradient(180deg, #7a2633, var(--m-wine)); border: 1px solid #a8434f; padding: 10px 16px; border-radius: 8px; cursor: pointer; min-height: 44px; }
.accuse:hover, .accuse:focus-visible { filter: brightness(1.15); }
@media (max-width: 820px) {
  .tr .stat:nth-child(3) { display: none; }
  .near { bottom: 170px; max-width: 220px; }
  .accuse { bottom: 170px; }
  .lockhint { bottom: 222px; }
  .subs { bottom: 150px; }
}
</style>
