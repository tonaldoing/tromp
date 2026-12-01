<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useGastosStore } from '../stores/gastos'
import { formatearDinero } from '../utils/formato'
import { PiggyBank, Flame } from 'lucide-vue-next'

const store = useGastosStore()
const {
  ahorroConfig,
  ahorroUsdDelMes,
  fondoTotalUsd,
  fechaEstimadaMeta,
  totalAhorroDelMes,
  racha,
} = storeToRefs(store)

const usd = (n: number) => `USD ${formatearDinero(n)}`

const metaMes = computed(() => ahorroConfig.value?.metaMensualUsd || 0)
const progresoMes = computed(() =>
  metaMes.value > 0 ? Math.min(ahorroUsdDelMes.value / metaMes.value, 1) : 0,
)

// Anillo: circunferencia de r=26
const CIRC = 2 * Math.PI * 26
const offsetAnillo = computed(() => CIRC * (1 - progresoMes.value))

const progresoFondo = computed(() => {
  const meta = ahorroConfig.value?.metaUsd || 0
  if (meta <= 0 || fondoTotalUsd.value === null) return 0
  return Math.min((fondoTotalUsd.value / meta) * 100, 100)
})

const textoFecha = computed(() => {
  const f = fechaEstimadaMeta.value
  if (!f) return ''
  if (progresoFondo.value >= 100) return 'Meta cumplida'
  const t = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(f)
  return `Llegás en ${t}`
})

const rachaTotal = computed(() => racha.value.cerrados + (racha.value.enCurso ? 1 : 0))
</script>

<template>
  <!-- Sin configurar: invitación corta -->
  <RouterLink
    v-if="!ahorroConfig"
    to="/ahorro"
    class="flex items-center gap-3 rounded-3xl p-4 mb-6 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-100"
  >
    <PiggyBank :size="22" class="shrink-0 text-positivo dark:text-emerald-400" />
    <span class="text-sm">
      <strong class="font-bold">Seguí tu fondo de ahorro acá.</strong>
      Cargá cuánto tenés y tu meta, y cada mes ves cuánto separaste.
    </span>
  </RouterLink>

  <section
    v-else
    aria-labelledby="titulo-ahorro"
    class="rounded-3xl p-5 mb-6 bg-emerald-600 dark:bg-emerald-800 text-white"
  >
    <div class="flex items-center gap-4">
      <!-- Anillo de la meta del mes -->
      <div class="relative w-16 h-16 shrink-0" v-if="metaMes > 0">
        <svg viewBox="0 0 64 64" class="w-16 h-16 -rotate-90" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r="26"
            fill="none"
            stroke="rgb(255 255 255 / 0.25)"
            stroke-width="7"
          />
          <circle
            cx="32"
            cy="32"
            r="26"
            fill="none"
            stroke="white"
            stroke-width="7"
            stroke-linecap="round"
            :stroke-dasharray="CIRC"
            :stroke-dashoffset="offsetAnillo"
            class="transition-[stroke-dashoffset] duration-700"
          />
        </svg>
        <span
          class="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums"
        >
          {{ Math.round(progresoMes * 100) }}%
        </span>
      </div>
      <PiggyBank v-else :size="40" class="shrink-0 opacity-90" aria-hidden="true" />

      <div class="min-w-0">
        <h2 id="titulo-ahorro" class="text-sm text-emerald-50">Este mes separaste</h2>
        <p class="text-3xl font-black tracking-tight tabular-nums">{{ usd(ahorroUsdDelMes) }}</p>
        <p class="text-xs text-emerald-50/90">
          <template v-if="metaMes > 0">de {{ usd(metaMes) }} que te propusiste</template>
          <template v-if="totalAhorroDelMes > 0">
            {{ metaMes > 0 ? '·' : '' }} ${{ formatearDinero(totalAhorroDelMes) }} en pesos
          </template>
        </p>
      </div>
    </div>

    <!-- Fondo total -->
    <div class="mt-5" v-if="fondoTotalUsd !== null">
      <div class="flex justify-between items-baseline text-sm mb-1.5">
        <span>
          Fondo: <strong class="tabular-nums">{{ usd(fondoTotalUsd) }}</strong>
          <template v-if="ahorroConfig.metaUsd > 0">
            de <span class="tabular-nums">{{ usd(ahorroConfig.metaUsd) }}</span>
          </template>
        </span>
        <RouterLink to="/ahorro" class="text-xs font-bold underline underline-offset-2">
          Ajustar
        </RouterLink>
      </div>
      <div
        v-if="ahorroConfig.metaUsd > 0"
        class="h-2 rounded-full bg-white/25 overflow-hidden"
        role="progressbar"
        :aria-valuenow="Math.round(progresoFondo)"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Avance del fondo hacia la meta"
      >
        <div
          class="h-full rounded-full bg-white transition-[width] duration-700"
          :style="{ width: progresoFondo + '%' }"
        ></div>
      </div>
      <p v-if="textoFecha" class="text-xs text-emerald-50/90 mt-1.5">{{ textoFecha }}</p>
    </div>

    <!-- Racha -->
    <p
      v-if="rachaTotal > 0"
      class="mt-4 pt-3 border-t border-white/20 text-sm flex items-center gap-2"
    >
      <Flame :size="16" class="text-amber-300 shrink-0" aria-hidden="true" />
      <span>
        <strong>{{ rachaTotal }} {{ rachaTotal === 1 ? 'mes' : 'meses seguidos' }}</strong>
        cumpliendo topes{{ racha.enCurso ? ' (contando este)' : '' }}
      </span>
    </p>
    <p
      v-else-if="racha.cortada"
      class="mt-4 pt-3 border-t border-white/20 text-xs text-emerald-50/90"
    >
      Este mes te pasaste de un tope, así que la racha arranca de nuevo el mes que viene.
    </p>
  </section>
</template>
