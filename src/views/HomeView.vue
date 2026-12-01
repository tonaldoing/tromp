<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useGastosStore } from '../stores/gastos'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { storeToRefs } from 'pinia'
import MonthSelector from '../components/MonthSelector.vue'
import TarjetaAhorro from '../components/TarjetaAhorro.vue'
import PorPagar from '../components/PorPagar.vue'
import AvisosMes from '../components/AvisosMes.vue'
import { esEfectivo } from '../stores/gastos'
import { getIcono } from '../utils/icons'
import { formatearDinero, formatearMontoInput, limpiarMontoInput } from '../utils/formato'
import { generarResumenMd } from '../utils/exportar'

import {
  ArrowDownLeft,
  PiggyBank,
  Inbox,
  LogOut,
  ClipboardPaste,
  FileDown,
  Landmark,
  Check,
  X,
} from 'lucide-vue-next'
import { ref, computed } from 'vue'

const store = useGastosStore()
const authStore = useAuthStore()
const ui = useUiStore()

const {
  movimientosDelMes,
  cargando,
  resumenMes,
  estadoPresupuesto,
  presupuestoConfigurado,
  categoriasConsumo,
  saldoEstimado,
  recortes,
  promediosEtiqueta,
} = storeToRefs(store)

const topesActivos = computed(() =>
  categoriasConsumo.value.filter((c) => (estadoPresupuesto.value[c.nombre]?.total || 0) > 0),
)

const hayPrevistos = computed(() => movimientosDelMes.value.some((m) => !esEfectivo(m)))

const filasBalance = computed(() => [
  {
    etiqueta: 'Ingresos',
    real: resumenMes.value.real.ingresos,
    proy: resumenMes.value.proyectado.ingresos,
  },
  {
    etiqueta: 'Gastos',
    real: resumenMes.value.real.gastos,
    proy: resumenMes.value.proyectado.gastos,
  },
  {
    etiqueta: 'Ahorro',
    real: resumenMes.value.real.ahorro,
    proy: resumenMes.value.proyectado.ahorro,
  },
])

const plata = (n: number) => `${n < 0 ? '−' : ''}$${formatearDinero(Math.abs(n))}`

// Color de la barra de tope según cuánto del tope está comprometido
const colorBarra = (porcentaje: number, prop: 'bg' | 'text') => {
  // Clases completas, para que Tailwind las detecte al compilar
  const clases = {
    bg: ['bg-red-500', 'bg-amber-500', 'bg-emerald-500'],
    text: ['text-red-500', 'text-amber-500', 'text-emerald-500'],
  }[prop]
  return clases[porcentaje >= 100 ? 0 : porcentaje >= 80 ? 1 : 2]
}

const iconoCategoria = (nombre: string) =>
  getIcono(store.categorias.find((c) => c.nombre === nombre)?.icono || 'star')

// --- Calibración del saldo de cuenta ---
const calibrando = ref(false)
const saldoInput = ref('')

const onInputSaldo = (event: Event) => {
  const input = event.target as HTMLInputElement
  const cleaned = limpiarMontoInput(input.value)
  if (cleaned === null) {
    input.value = formatearMontoInput(saldoInput.value)
    return
  }
  saldoInput.value = cleaned
  input.value = formatearMontoInput(cleaned)
}

const guardarSaldo = async () => {
  const valor = Number(saldoInput.value)
  if (!saldoInput.value || isNaN(valor)) return
  try {
    await store.calibrarSaldo(valor)
    ui.toast('Saldo calibrado: la app lo proyecta desde ahora ✔', 'exito')
    calibrando.value = false
    saldoInput.value = ''
  } catch (error) {
    console.error('Error calibrando saldo:', error)
    ui.toast('No se pudo guardar el saldo. Intentá de nuevo.', 'error')
  }
}

const formatearFecha = (fecha: Date) => {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(fecha)
}

// Exporta el resumen del mes visible en Markdown: lo copia al portapapeles,
// con descarga de archivo como plan B si el portapapeles no está disponible
const exportarMes = async () => {
  const md = generarResumenMd(store.fechaVisual, movimientosDelMes.value)
  const nombreMes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(store.fechaVisual)

  try {
    await navigator.clipboard.writeText(md)
    ui.toast(`Resumen de ${nombreMes} copiado al portapapeles 📋`, 'exito')
  } catch {
    const blob = new Blob([md], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `trompocostos-${store.fechaVisual.getFullYear()}-${String(store.fechaVisual.getMonth() + 1).padStart(2, '0')}.md`
    a.click()
    URL.revokeObjectURL(url)
    ui.toast(`Resumen de ${nombreMes} descargado como archivo`, 'info')
  }
}
</script>

<template>
  <div class="px-5 pt-6 pb-28 bg-gray-50 dark:bg-slate-900 min-h-screen">
    <!-- Header -->
    <header class="flex justify-between items-start mb-6 gap-4">
      <div class="flex-1 min-w-0">
        <h1 class="text-2xl font-extrabold text-gray-900 dark:text-slate-100 tracking-tight">
          Hola, {{ authStore.userProfile?.displayName?.split(' ')[0] || 'Usuario' }}
        </h1>
      </div>

      <button
        @click="exportarMes"
        aria-label="Exportar resumen del mes"
        class="w-11 h-11 flex items-center justify-center bg-white dark:bg-slate-800 rounded-full border border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400 hover:text-primario active:scale-95 transition-[color,transform] shrink-0"
        title="Exportar resumen del mes"
      >
        <FileDown :size="18" />
      </button>

      <RouterLink
        to="/import"
        aria-label="Importar movimientos"
        class="w-11 h-11 flex items-center justify-center bg-white dark:bg-slate-800 rounded-full border border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400 hover:text-primario active:scale-95 transition-[color,transform] shrink-0"
        title="Importar movimientos"
      >
        <ClipboardPaste :size="18" />
      </RouterLink>

      <button
        @click="authStore.logout()"
        aria-label="Cerrar sesión"
        class="w-11 h-11 flex items-center justify-center bg-white dark:bg-slate-800 rounded-full border border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 active:scale-95 transition-[color,transform] shrink-0"
        title="Cerrar sesión"
      >
        <LogOut :size="18" />
      </button>
    </header>

    <MonthSelector />

    <AvisosMes />

    <!-- El ahorro primero: es el logro del mes -->
    <TarjetaAhorro />

    <!-- Balance: Real (lo que ya pasó) vs Proyectado (cómo terminás el mes) -->
    <section
      aria-labelledby="titulo-balance"
      class="bg-white dark:bg-slate-800 rounded-3xl p-5 mb-8 border border-gray-100 dark:border-slate-700"
    >
      <h2 id="titulo-balance" class="sr-only">Balance del mes</h2>

      <div class="grid grid-cols-2 gap-4 mb-5">
        <div>
          <p class="text-sm text-gray-500 dark:text-slate-400">Libre real</p>
          <p
            class="text-2xl min-[400px]:text-3xl font-black tracking-tight tabular-nums whitespace-nowrap"
            :class="
              resumenMes.real.libre < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-gray-900 dark:text-slate-100'
            "
          >
            {{ plata(resumenMes.real.libre) }}
          </p>
          <p class="text-xs text-gray-500 dark:text-slate-400">lo que ya pasó</p>
        </div>
        <div>
          <p class="text-sm text-gray-500 dark:text-slate-400">Libre proyectado</p>
          <p
            class="text-2xl min-[400px]:text-3xl font-black tracking-tight tabular-nums whitespace-nowrap"
            :class="
              resumenMes.proyectado.libre < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-gray-900 dark:text-slate-100'
            "
          >
            {{ plata(resumenMes.proyectado.libre) }}
          </p>
          <p class="text-xs text-gray-500 dark:text-slate-400">
            {{ hayPrevistos ? 'con lo previsto' : 'sin previstos pendientes' }}
          </p>
        </div>
      </div>

      <table class="w-full text-sm">
        <caption class="sr-only">
          Ingresos, gastos y ahorro del mes, real y proyectado
        </caption>
        <thead>
          <tr class="text-xs text-gray-500 dark:text-slate-400">
            <th scope="col" class="text-left font-medium pb-1"></th>
            <th scope="col" class="text-right font-medium pb-1">Real</th>
            <th scope="col" class="text-right font-medium pb-1">Proyectado</th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          <tr
            v-for="fila in filasBalance"
            :key="fila.etiqueta"
            class="border-t border-gray-100 dark:border-slate-700"
          >
            <th
              scope="row"
              class="text-left font-semibold py-2 flex items-center gap-1.5"
              :class="
                fila.etiqueta === 'Ahorro'
                  ? 'text-positivo dark:text-emerald-400'
                  : 'text-gray-700 dark:text-slate-300'
              "
            >
              <PiggyBank v-if="fila.etiqueta === 'Ahorro'" :size="14" aria-hidden="true" />
              {{ fila.etiqueta }}
            </th>
            <td
              class="text-right py-2"
              :class="
                fila.etiqueta === 'Ahorro'
                  ? 'text-positivo dark:text-emerald-400 font-semibold'
                  : 'text-gray-900 dark:text-slate-100'
              "
            >
              ${{ formatearDinero(fila.real) }}
            </td>
            <td
              class="text-right py-2"
              :class="
                fila.etiqueta === 'Ahorro'
                  ? 'text-positivo dark:text-emerald-400 font-semibold'
                  : 'text-gray-500 dark:text-slate-400'
              "
            >
              ${{ formatearDinero(fila.proy) }}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Saldo estimado de la cuenta -->
      <div class="mt-3 pt-4 border-t border-gray-100 dark:border-slate-700">
        <div v-if="!calibrando" class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-gray-600 dark:text-slate-300 min-w-0">
            <Landmark :size="14" class="shrink-0" aria-hidden="true" />
            <span class="text-sm truncate">Saldo en cuenta</span>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <span
              v-if="saldoEstimado !== null"
              class="font-bold tabular-nums text-gray-900 dark:text-slate-100"
              :class="saldoEstimado < 0 ? 'text-red-600 dark:text-red-400' : ''"
            >
              {{ plata(saldoEstimado) }}
            </span>
            <button
              @click="calibrando = true"
              class="text-sm font-bold text-primario dark:text-blue-300 hover:text-primario-hover py-2"
            >
              {{ saldoEstimado === null ? 'Configurar' : 'Calibrar' }}
            </button>
          </div>
        </div>

        <div v-else>
          <label for="saldo-real" class="text-sm text-gray-600 dark:text-slate-300">
            Saldo real de tu cuenta hoy
          </label>
          <div class="flex items-center gap-2 mt-1">
            <span class="text-lg font-bold text-gray-500 dark:text-slate-400">$</span>
            <input
              id="saldo-real"
              :value="formatearMontoInput(saldoInput)"
              @input="onInputSaldo"
              @keyup.enter="guardarSaldo"
              type="text"
              inputmode="decimal"
              class="flex-1 min-w-0 text-lg font-bold text-gray-900 dark:text-slate-100 bg-gray-50 dark:bg-slate-900 rounded-lg px-2 py-1"
            />
            <button
              @click="guardarSaldo"
              :disabled="!saldoInput"
              aria-label="Guardar saldo"
              class="w-11 h-11 flex items-center justify-center rounded-full bg-primario text-white active:scale-95 transition-transform disabled:opacity-40"
            >
              <Check :size="16" stroke-width="3" />
            </button>
            <button
              @click="((calibrando = false), (saldoInput = ''))"
              aria-label="Cancelar"
              class="w-11 h-11 flex items-center justify-center rounded-full bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-slate-400 active:scale-95 transition-transform"
            >
              <X :size="16" />
            </button>
          </div>
          <p class="text-xs text-gray-500 dark:text-slate-400 mt-2">
            La app lo va a mover con cada movimiento que confirmes de acá en adelante. Los previstos
            no lo tocan hasta que los marcás con ✓.
          </p>
        </div>
      </div>
    </section>

    <!-- Por pagar / Por cobrar -->
    <PorPagar />

    <!-- Progreso de topes: pagado lleno, previsto rayado -->
    <section v-if="presupuestoConfigurado && topesActivos.length" class="mb-8">
      <div class="flex justify-between items-baseline mb-3">
        <h3 class="text-lg font-bold text-gray-800 dark:text-slate-200">Topes del mes</h3>
        <RouterLink
          to="/budget"
          class="text-sm font-bold text-primario dark:text-blue-300 hover:text-primario-hover py-2"
        >
          Editar topes
        </RouterLink>
      </div>
      <p
        v-if="hayPrevistos"
        class="flex items-center gap-4 text-xs text-gray-500 dark:text-slate-400 mb-3"
      >
        <span class="flex items-center gap-1.5"
          ><span class="w-4 h-2 rounded-full bg-gray-500 dark:bg-slate-400"></span>Pagado</span
        >
        <span class="flex items-center gap-1.5"
          ><span class="w-4 h-2 rounded-full rayado text-gray-500 dark:text-slate-400"></span
          >Previsto</span
        >
      </p>

      <ul
        class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-700"
      >
        <li v-for="cat in topesActivos" :key="cat.id" class="p-4">
          <div class="flex items-center justify-between mb-2 gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <component
                :is="getIcono(cat.icono)"
                :size="16"
                class="text-gray-500 dark:text-slate-400 shrink-0"
                aria-hidden="true"
              />
              <span class="text-sm font-bold text-gray-800 dark:text-slate-200 truncate">{{
                cat.nombre
              }}</span>
            </div>
            <p class="text-sm tabular-nums text-gray-900 dark:text-slate-100 shrink-0">
              ${{ formatearDinero(estadoPresupuesto[cat.nombre]?.gastado || 0) }}
              <span class="text-gray-500 dark:text-slate-400"
                >/ ${{ formatearDinero(estadoPresupuesto[cat.nombre]?.total || 0) }}</span
              >
            </p>
          </div>

          <div
            class="w-full bg-gray-100 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden flex"
            role="progressbar"
            :aria-valuenow="Math.round(estadoPresupuesto[cat.nombre]?.porcentaje || 0)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="`${cat.nombre}: ${Math.round(estadoPresupuesto[cat.nombre]?.porcentaje || 0)}% del tope`"
          >
            <div
              class="h-full transition-[width] duration-500"
              :class="colorBarra(estadoPresupuesto[cat.nombre]?.porcentaje || 0, 'bg')"
              :style="{ width: (estadoPresupuesto[cat.nombre]?.porcentajePagado || 0) + '%' }"
            ></div>
            <div
              class="h-full rayado transition-[width] duration-500"
              :class="colorBarra(estadoPresupuesto[cat.nombre]?.porcentaje || 0, 'text')"
              :style="{ width: (estadoPresupuesto[cat.nombre]?.porcentajePrevisto || 0) + '%' }"
            ></div>
          </div>

          <div class="flex items-center justify-between mt-2 text-xs">
            <p class="text-gray-500 dark:text-slate-400">
              <template v-if="(estadoPresupuesto[cat.nombre]?.previsto || 0) > 0">
                ${{ formatearDinero(estadoPresupuesto[cat.nombre]?.previsto || 0) }} previsto
              </template>
              <template v-else>
                {{ (estadoPresupuesto[cat.nombre]?.porcentaje || 0).toFixed(0) }}% usado
              </template>
            </p>
            <p
              class="font-bold"
              :class="
                (estadoPresupuesto[cat.nombre]?.restante || 0) < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-positivo dark:text-emerald-400'
              "
            >
              {{ (estadoPresupuesto[cat.nombre]?.restante || 0) < 0 ? 'Te pasaste' : 'Quedan' }}
              ${{ formatearDinero(Math.abs(estadoPresupuesto[cat.nombre]?.restante || 0)) }}
            </p>
          </div>
        </li>
      </ul>
    </section>

    <!-- Lo que dejaste de gastar vs tu promedio de antes -->
    <section v-if="recortes.length" class="mb-8" aria-labelledby="titulo-recortes">
      <h3 id="titulo-recortes" class="text-lg font-bold text-gray-800 dark:text-slate-200">
        Lo que dejaste de gastar
      </h3>
      <p class="text-sm text-gray-500 dark:text-slate-400 mb-3">
        Este mes contra tu promedio{{ promediosEtiqueta ? ` de ${promediosEtiqueta}` : '' }}
      </p>
      <ul
        class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-700"
      >
        <li v-for="r in recortes" :key="r.categoria" class="p-4 flex items-center gap-3">
          <component
            :is="getIcono(r.icono)"
            :size="18"
            class="text-gray-500 dark:text-slate-400 shrink-0"
            aria-hidden="true"
          />
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-gray-800 dark:text-slate-200">{{ r.categoria }}</p>
            <p class="text-xs text-gray-500 dark:text-slate-400 tabular-nums">
              ${{ formatearDinero(r.ahora) }} este mes vs ${{ formatearDinero(r.antes) }} antes
            </p>
          </div>
          <p class="text-right shrink-0">
            <span class="block text-xs text-gray-500 dark:text-slate-400">te ahorraste</span>
            <span class="font-bold text-positivo dark:text-emerald-400 tabular-nums"
              >${{ formatearDinero(r.diferencia) }}</span
            >
          </p>
        </li>
      </ul>
    </section>

    <!-- Movimientos -->
    <div class="flex justify-between items-baseline mb-3">
      <h3 class="text-lg font-bold text-gray-800 dark:text-slate-200">Movimientos</h3>
      <span class="text-sm text-gray-500 dark:text-slate-400"
        >{{ movimientosDelMes.length }} registros</span
      >
    </div>

    <!-- Loading state -->
    <div v-if="cargando" class="flex flex-col gap-3" aria-busy="true">
      <div
        v-for="i in 3"
        :key="i"
        class="bg-white dark:bg-slate-800 p-4 rounded-2xl h-16 animate-pulse border border-gray-100 dark:border-slate-700"
      ></div>
    </div>

    <!-- Empty state -->
    <div
      v-else-if="movimientosDelMes.length === 0"
      class="flex flex-col items-center justify-center py-16 text-center"
    >
      <Inbox :size="40" stroke-width="1.5" class="text-gray-300 dark:text-slate-600 mb-3" />
      <p class="font-bold text-gray-600 dark:text-slate-300">Todavía nada este mes</p>
      <p class="text-sm text-gray-500 dark:text-slate-400 mt-1">
        Cargá un movimiento con el + o importá tu previsión.
      </p>
    </div>

    <!-- Lista de movimientos -->
    <ul
      v-else
      class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-700 overflow-hidden"
    >
      <li v-for="mov in movimientosDelMes" :key="mov.id">
        <RouterLink
          :to="`/edit/${mov.id}`"
          class="flex justify-between items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-slate-700/50 active:bg-gray-100 dark:active:bg-slate-700 transition-colors"
        >
          <div class="flex items-center gap-3 min-w-0">
            <component
              :is="mov.tipo === 'ingreso' ? ArrowDownLeft : iconoCategoria(mov.categoria)"
              :size="20"
              stroke-width="2.2"
              aria-hidden="true"
              class="shrink-0"
              :class="
                mov.tipo === 'ingreso' || store.esAhorro(mov)
                  ? 'text-positivo dark:text-emerald-400'
                  : 'text-gray-500 dark:text-slate-400'
              "
            />
            <div class="flex flex-col min-w-0">
              <span
                class="font-semibold text-gray-800 dark:text-slate-200 leading-tight truncate"
                >{{ mov.descripcion }}</span
              >
              <span class="text-xs text-gray-500 dark:text-slate-400 mt-0.5 truncate">
                {{ mov.categoria }} · {{ formatearFecha(mov.fecha) }}
                <template v-if="mov.totalCuotas && mov.totalCuotas > 1">
                  · cuota {{ mov.cuotaActual }}/{{ mov.totalCuotas }}</template
                >
              </span>
            </div>
          </div>

          <div class="text-right shrink-0">
            <p
              class="font-bold tabular-nums"
              :class="[
                mov.tipo === 'ingreso' || store.esAhorro(mov)
                  ? 'text-positivo dark:text-emerald-400'
                  : 'text-gray-900 dark:text-slate-100',
                !esEfectivo(mov) ? 'opacity-60' : '',
              ]"
            >
              {{ mov.tipo === 'ingreso' ? '+' : store.esAhorro(mov) ? '' : '−' }}${{
                formatearDinero(mov.monto)
              }}
            </p>
            <p
              v-if="!esEfectivo(mov)"
              class="text-xs font-semibold text-amber-700 dark:text-amber-400"
            >
              Previsto
            </p>
            <p v-else-if="mov.usd" class="text-xs text-positivo dark:text-emerald-400">
              USD {{ formatearDinero(mov.usd) }}
            </p>
          </div>
        </RouterLink>
      </li>
    </ul>

    <p class="text-center text-xs text-gray-400 dark:text-slate-500 mt-10">
      Trompocostos · hecho por
      <a
        href="https://feelolab.com"
        target="_blank"
        rel="noopener"
        class="underline underline-offset-2 hover:text-gray-600 dark:hover:text-slate-300"
        >Feelolab</a
      >
    </p>
  </div>
</template>

<style scoped>
/* Previsto: rayas diagonales en el color de la barra (currentColor) */
.rayado {
  background-image: repeating-linear-gradient(-45deg, currentColor 0 3px, transparent 3px 6px);
  opacity: 0.55;
}
</style>
