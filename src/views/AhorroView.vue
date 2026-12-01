<script setup lang="ts">
// Configuración del ahorro: qué categoría es "de ahorro", el fondo en USD
// con su meta, y el promedio de antes por categoría para medir los recortes.
import { ref, reactive, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useGastosStore } from '../stores/gastos'
import { useUiStore } from '../stores/ui'
import { getIcono } from '../utils/icons'
import { formatearMontoInput, limpiarMontoInput } from '../utils/formato'
import { ArrowLeft, Calculator, Loader2 } from 'lucide-vue-next'

const store = useGastosStore()
const ui = useUiStore()
const router = useRouter()
const {
  categoriasGasto,
  categoriasConsumo,
  ahorroConfig,
  fondoTotalUsd,
  promedios,
  promediosEtiqueta,
} = storeToRefs(store)

// --- Categoría de ahorro ---
const categoriaAhorro = computed(() => categoriasGasto.value.find((c) => c.ahorro)?.nombre || '')
const guardandoCategoria = ref(false)

const elegirCategoria = async (nombre: string) => {
  guardandoCategoria.value = true
  try {
    // Si no existe ninguna, se crea "Ahorro" y se marca
    if (nombre === '__nueva__') {
      await store.agregarCategoria({
        id: `ahorro_${Date.now()}`,
        nombre: 'Ahorro',
        icono: 'piggy-bank',
        tipo: 'gasto',
      })
      nombre = 'Ahorro'
    }
    await store.definirCategoriaAhorro(nombre)
    ui.toast(nombre ? `"${nombre}" ahora cuenta como ahorro` : 'Sin categoría de ahorro', 'exito')
  } catch (error) {
    console.error('Error definiendo categoría de ahorro:', error)
    ui.toast(error instanceof Error ? error.message : 'No se pudo guardar', 'error')
  } finally {
    guardandoCategoria.value = false
  }
}

const hayCategoriaLlamadaAhorro = computed(() =>
  categoriasGasto.value.some((c) => c.nombre.toLowerCase() === 'ahorro'),
)

// --- Fondo y metas (en USD) ---
const montos = reactive({ fondo: '', meta: '', metaMensual: '' })
const guardandoFondo = ref(false)

watch(
  [ahorroConfig, fondoTotalUsd],
  () => {
    if (!ahorroConfig.value) return
    montos.fondo = String(fondoTotalUsd.value ?? ahorroConfig.value.fondoUsd)
    montos.meta = ahorroConfig.value.metaUsd ? String(ahorroConfig.value.metaUsd) : ''
    montos.metaMensual = ahorroConfig.value.metaMensualUsd
      ? String(ahorroConfig.value.metaMensualUsd)
      : ''
  },
  { immediate: true },
)

const alTipear = (clave: keyof typeof montos, event: Event) => {
  const input = event.target as HTMLInputElement
  const cleaned = limpiarMontoInput(input.value)
  if (cleaned === null) {
    input.value = formatearMontoInput(montos[clave])
    return
  }
  montos[clave] = cleaned
  input.value = formatearMontoInput(cleaned)
}

const guardarFondo = async () => {
  const fondoNum = Number(montos.fondo) || 0
  guardandoFondo.value = true
  try {
    // Si cambió el fondo, se vuelve a anclar hoy con el valor nuevo
    const cambioFondo = fondoTotalUsd.value === null || fondoNum !== fondoTotalUsd.value
    await store.guardarAhorroConfig(
      {
        fondoUsd: cambioFondo ? fondoNum : ahorroConfig.value!.fondoUsd,
        metaUsd: Number(montos.meta) || 0,
        metaMensualUsd: Number(montos.metaMensual) || 0,
      },
      cambioFondo,
    )
    ui.toast('Fondo de ahorro guardado', 'exito')
  } catch (error) {
    console.error('Error guardando ahorro:', error)
    ui.toast('No se pudo guardar. Intentá de nuevo.', 'error')
  } finally {
    guardandoFondo.value = false
  }
}

// --- Promedio de antes por categoría ---
const valoresPromedio = ref<Record<string, string>>({})
const etiqueta = ref('')
const guardandoPromedios = ref(false)

watch(
  [promedios, promediosEtiqueta],
  () => {
    const v: Record<string, string> = {}
    Object.entries(promedios.value).forEach(([k, n]) => (v[k] = String(n)))
    valoresPromedio.value = v
    etiqueta.value = promediosEtiqueta.value
  },
  { immediate: true },
)

const hoy = new Date()
const ultimoMesCerrado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 15)
const rangoSugerido = computed(
  () => store.calcularPromediosDesdeDatos(ultimoMesCerrado, 3).etiqueta,
)

const calcular = () => {
  const { valores, etiqueta: e } = store.calcularPromediosDesdeDatos(ultimoMesCerrado, 3)
  if (Object.keys(valores).length === 0) {
    ui.toast(`No hay gastos cargados en ${e} para calcular`, 'info')
    return
  }
  const v: Record<string, string> = {}
  Object.entries(valores).forEach(([k, n]) => (v[k] = String(n)))
  valoresPromedio.value = v
  etiqueta.value = e
  ui.toast(`Promedios de ${e} calculados. Revisalos y guardá.`, 'info')
}

const guardarPromedios = async () => {
  guardandoPromedios.value = true
  const limpio: Record<string, number> = {}
  Object.entries(valoresPromedio.value).forEach(([k, v]) => {
    const n = Number(v)
    if (n > 0) limpio[k] = n
  })
  try {
    await store.guardarPromedios(limpio, etiqueta.value.trim())
    ui.toast('Promedios guardados', 'exito')
  } catch (error) {
    console.error('Error guardando promedios:', error)
    ui.toast('No se pudo guardar. Intentá de nuevo.', 'error')
  } finally {
    guardandoPromedios.value = false
  }
}

const alTipearPromedio = (cat: string) => (event: Event) => {
  const input = event.target as HTMLInputElement
  const cleaned = limpiarMontoInput(input.value)
  if (cleaned === null) {
    input.value = formatearMontoInput(valoresPromedio.value[cat] || '')
    return
  }
  valoresPromedio.value = { ...valoresPromedio.value, [cat]: cleaned }
  input.value = formatearMontoInput(cleaned)
}

const campo =
  'w-full text-lg font-bold text-gray-900 dark:text-slate-100 bg-gray-50 dark:bg-slate-900 rounded-xl px-3 py-2.5'
</script>

<template>
  <div class="px-5 pt-6 pb-32 bg-gray-50 dark:bg-slate-900 min-h-screen">
    <header class="flex items-center gap-4 mb-6">
      <button
        @click="router.back()"
        aria-label="Volver"
        class="w-11 h-11 flex items-center justify-center bg-white dark:bg-slate-800 rounded-full border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 active:scale-95 transition-transform"
      >
        <ArrowLeft :size="20" />
      </button>
      <h1 class="text-2xl font-extrabold text-gray-900 dark:text-slate-100 tracking-tight">
        Ahorro
      </h1>
    </header>

    <!-- 1. Categoría -->
    <section class="mb-8" aria-labelledby="t-cat">
      <h2 id="t-cat" class="text-lg font-bold text-gray-800 dark:text-slate-200">
        Categoría de ahorro
      </h2>
      <p class="text-sm text-gray-500 dark:text-slate-400 mb-3">
        Lo que cargues en esta categoría no cuenta como gasto: se muestra aparte y en verde.
      </p>
      <label for="cat-ahorro" class="sr-only">Categoría de ahorro</label>
      <select
        id="cat-ahorro"
        :value="categoriaAhorro"
        :disabled="guardandoCategoria"
        @change="elegirCategoria(($event.target as HTMLSelectElement).value)"
        :class="campo"
        class="border border-gray-200 dark:border-slate-700"
      >
        <option value="">Ninguna</option>
        <option v-for="c in categoriasGasto" :key="c.id" :value="c.nombre">{{ c.nombre }}</option>
        <option v-if="!hayCategoriaLlamadaAhorro" value="__nueva__">+ Crear "Ahorro"</option>
      </select>
    </section>

    <!-- 2. Fondo -->
    <section class="mb-8" aria-labelledby="t-fondo">
      <h2 id="t-fondo" class="text-lg font-bold text-gray-800 dark:text-slate-200">
        Fondo en dólares
      </h2>
      <p class="text-sm text-gray-500 dark:text-slate-400 mb-3">
        Poné lo que tenés hoy. Desde acá se le suman los USD de cada ahorro que confirmes.
      </p>
      <div
        class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-4 space-y-4"
      >
        <div>
          <label
            for="fondo"
            class="block text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1"
            >Fondo actual (USD)</label
          >
          <input
            id="fondo"
            :value="formatearMontoInput(montos.fondo)"
            @input="alTipear('fondo', $event)"
            type="text"
            inputmode="decimal"
            :class="campo"
          />
        </div>
        <div>
          <label
            for="meta"
            class="block text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1"
            >Meta del fondo (USD)</label
          >
          <input
            id="meta"
            :value="formatearMontoInput(montos.meta)"
            @input="alTipear('meta', $event)"
            type="text"
            inputmode="decimal"
            :class="campo"
          />
        </div>
        <div>
          <label
            for="meta-mensual"
            class="block text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1"
            >Cuánto querés separar por mes (USD)</label
          >
          <input
            id="meta-mensual"
            :value="formatearMontoInput(montos.metaMensual)"
            @input="alTipear('metaMensual', $event)"
            type="text"
            inputmode="decimal"
            :class="campo"
          />
          <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">
            Es el anillo de la tarjeta y el ritmo para estimar cuándo llegás.
          </p>
        </div>
        <button
          @click="guardarFondo"
          :disabled="guardandoFondo"
          class="w-full py-3 rounded-xl bg-positivo text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Loader2 v-if="guardandoFondo" :size="18" class="animate-spin" />
          Guardar fondo
        </button>
      </div>
    </section>

    <!-- 3. Promedios -->
    <section aria-labelledby="t-prom">
      <h2 id="t-prom" class="text-lg font-bold text-gray-800 dark:text-slate-200">
        Cuánto gastabas antes
      </h2>
      <p class="text-sm text-gray-500 dark:text-slate-400 mb-3">
        Tu promedio mensual por categoría. Home lo compara con el mes y te muestra cuánto te
        ahorraste con cada recorte.
      </p>

      <button
        @click="calcular"
        class="w-full mb-3 py-3 rounded-xl border-2 border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-300 font-bold flex items-center justify-center gap-2"
      >
        <Calculator :size="18" aria-hidden="true" />
        Calcular con mis gastos de {{ rangoSugerido }}
      </button>

      <ul
        class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-700"
      >
        <li
          v-for="cat in categoriasConsumo"
          :key="cat.id"
          class="flex items-center gap-3 px-4 py-2"
        >
          <component
            :is="getIcono(cat.icono)"
            :size="18"
            class="text-gray-500 dark:text-slate-400 shrink-0"
            aria-hidden="true"
          />
          <label
            :for="`prom-${cat.id}`"
            class="flex-1 text-sm font-semibold text-gray-800 dark:text-slate-200"
            >{{ cat.nombre }}</label
          >
          <span class="text-gray-500 dark:text-slate-400">$</span>
          <input
            :id="`prom-${cat.id}`"
            :value="formatearMontoInput(valoresPromedio[cat.nombre] || '')"
            @input="alTipearPromedio(cat.nombre)($event)"
            type="text"
            inputmode="decimal"
            class="w-32 text-right font-bold text-gray-900 dark:text-slate-100 bg-gray-50 dark:bg-slate-900 rounded-lg px-2 py-2 tabular-nums"
          />
        </li>
      </ul>

      <label
        for="etiqueta"
        class="block text-sm font-semibold text-gray-700 dark:text-slate-300 mt-4 mb-1"
        >Período de referencia</label
      >
      <input
        id="etiqueta"
        v-model="etiqueta"
        type="text"
        :placeholder="`ej: ${rangoSugerido}`"
        :class="campo"
      />

      <button
        @click="guardarPromedios"
        :disabled="guardandoPromedios"
        class="w-full mt-4 py-3 rounded-xl bg-primario text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <Loader2 v-if="guardandoPromedios" :size="18" class="animate-spin" />
        Guardar promedios
      </button>
    </section>
  </div>
</template>
