<script setup lang="ts">
// Avisos que aparecen arriba de Home solo cuando corresponde:
// 1. Migración única de lo importado a "previsto".
// 2. Cierre de mes: el sobrante de los topes, sugerido como ahorro.
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useGastosStore } from '../stores/gastos'
import { useUiStore } from '../stores/ui'
import { formatearDinero } from '../utils/formato'
import { celebrar } from '../utils/celebrar'

const store = useGastosStore()
const ui = useUiStore()
const {
  configCargada,
  migracionPrevistosHecha,
  candidatosMigracion,
  mesVisibleCerrando,
  sobranteDelMes,
  cierres,
  fechaVisual,
  categoriasGasto,
  estadoPresupuesto,
  presupuestoConfigurado,
} = storeToRefs(store)

const procesando = ref(false)

// --- 1. Migración ---
const mostrarMigracion = computed(
  () =>
    configCargada.value && !migracionPrevistosHecha.value && candidatosMigracion.value.length > 0,
)

const resolverMigracion = async (marcar: boolean) => {
  procesando.value = true
  try {
    const n = await store.migrarImportadosAPrevistos(marcar)
    ui.toast(
      marcar ? `${n} movimientos pasaron a previstos` : 'Listo, quedan como estaban',
      'exito',
    )
  } catch (error) {
    console.error('Error migrando importados:', error)
    ui.toast('No se pudo completar. Intentá de nuevo.', 'error')
  } finally {
    procesando.value = false
  }
}

// --- 2. Cierre de mes ---
const categoriaAhorro = computed(() => categoriasGasto.value.find((c) => c.ahorro))
const mesKey = computed(() => store.mesKeyDe(fechaVisual.value))
const nombreMes = computed(() =>
  new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(fechaVisual.value),
)

const mostrarSobrante = computed(
  () => mesVisibleCerrando.value && sobranteDelMes.value.total > 0 && !cierres.value[mesKey.value],
)

const listaCategorias = computed(() => {
  const nombres = sobranteDelMes.value.items.map((i) => i.categoria)
  if (nombres.length <= 2) return nombres.join(' y ')
  return `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más`
})

const mandarAlAhorro = async () => {
  if (!categoriaAhorro.value) return
  procesando.value = true
  const hoy = new Date()
  const esMesActual = mesKey.value === store.mesKeyDe(hoy)
  const f = fechaVisual.value
  const fecha = esMesActual ? hoy : new Date(f.getFullYear(), f.getMonth() + 1, 0, 20, 0, 0)
  try {
    await store.agregarMovimiento(
      Math.round(sobranteDelMes.value.total),
      `Sobrante de ${nombreMes.value}`,
      categoriaAhorro.value.nombre,
      'gasto',
      1,
      fecha,
      { estado: 'efectivo', fechaPago: esMesActual ? undefined : hoy },
    )
    await store.registrarCierre(f, 'ahorrado')
    celebrar()
    ui.toast(`$${formatearDinero(sobranteDelMes.value.total)} al ahorro. Bien ahí.`, 'exito')
  } catch (error) {
    console.error('Error mandando sobrante al ahorro:', error)
    ui.toast('No se pudo crear el ahorro. Intentá de nuevo.', 'error')
  } finally {
    procesando.value = false
  }
}

const descartar = async () => {
  try {
    await store.registrarCierre(fechaVisual.value, 'descartado')
  } catch (error) {
    console.error('Error registrando cierre:', error)
  }
}

// --- Celebración de mes cerrado sin pasarse (una vez por mes y dispositivo) ---
const mesCerradoLimpio = computed(() => {
  const hoy = new Date()
  if (mesKey.value >= store.mesKeyDe(hoy) || !presupuestoConfigurado.value) return false
  return !Object.values(estadoPresupuesto.value).some((e) => e.excedido)
})

watch(
  mesCerradoLimpio,
  (limpio) => {
    if (!limpio) return
    const clave = `celebrado-${mesKey.value}`
    try {
      if (localStorage.getItem(clave)) return
      localStorage.setItem(clave, '1')
    } catch {
      return
    }
    celebrar()
  },
  { immediate: true },
)
</script>

<template>
  <div
    v-if="mostrarMigracion"
    class="rounded-2xl p-4 mb-6 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-950 dark:text-amber-100"
    role="region"
    aria-label="Ajuste de movimientos importados"
  >
    <p class="text-sm">
      <strong>Hay {{ candidatosMigracion.length }} movimientos importados</strong> de este mes en
      adelante que hoy cuentan como pagados. ¿Los marcamos como previstos? Después los vas
      confirmando con ✓ a medida que los pagues.
    </p>
    <div class="flex gap-2 mt-3">
      <button
        @click="resolverMigracion(true)"
        :disabled="procesando"
        class="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-bold disabled:opacity-50"
      >
        Marcar como previstos
      </button>
      <button
        @click="resolverMigracion(false)"
        :disabled="procesando"
        class="px-4 py-2.5 rounded-xl text-sm font-bold text-amber-900 dark:text-amber-200"
      >
        Dejar como están
      </button>
    </div>
  </div>

  <div
    v-if="mostrarSobrante"
    class="rounded-2xl p-4 mb-6 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-900/60"
    role="region"
    aria-label="Sobrante de topes del mes"
  >
    <p class="text-gray-800 dark:text-slate-200">
      Te sobraron
      <strong class="text-positivo dark:text-emerald-400 tabular-nums"
        >${{ formatearDinero(sobranteDelMes.total) }}</strong
      >
      de {{ listaCategorias }}.
      <template v-if="categoriaAhorro">¿Los mandás al ahorro?</template>
    </p>
    <div class="flex gap-2 mt-3">
      <button
        v-if="categoriaAhorro"
        @click="mandarAlAhorro"
        :disabled="procesando"
        class="px-4 py-2.5 rounded-xl bg-positivo text-white text-sm font-bold disabled:opacity-50"
      >
        Mandar al ahorro
      </button>
      <RouterLink
        v-else
        to="/ahorro"
        class="px-4 py-2.5 rounded-xl bg-positivo text-white text-sm font-bold"
      >
        Elegir categoría de ahorro
      </RouterLink>
      <button
        @click="descartar"
        class="px-4 py-2.5 rounded-xl text-sm font-bold text-gray-600 dark:text-slate-300"
      >
        Ahora no
      </button>
    </div>
  </div>
</template>
