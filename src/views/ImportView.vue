<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useGastosStore } from '../stores/gastos'
import { useUiStore } from '../stores/ui'
import { storeToRefs } from 'pinia'
import { getIcono } from '../utils/icons'
import { formatearDinero } from '../utils/formato'
import { parsearLineas } from '../utils/importar'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Tag,
  Calendar,
  TrendingUp,
  TrendingDown,
} from 'lucide-vue-next'

const store = useGastosStore()
const ui = useUiStore()
const { categoriasGasto, categoriasIngreso } = storeToRefs(store)
const router = useRouter()

// Tipo de movimiento a importar
const tipo = ref<'gasto' | 'ingreso'>('gasto')
const esIngreso = computed(() => tipo.value === 'ingreso')
const categoriasActivas = computed(() =>
  esIngreso.value ? categoriasIngreso.value : categoriasGasto.value,
)

const cambiarTipo = (nuevoTipo: 'gasto' | 'ingreso') => {
  if (tipo.value === nuevoTipo) return
  tipo.value = nuevoTipo
  // Las categorías del otro tipo no aplican: resetear la default
  categoriaDefecto.value = ''
}

// Mes destino: por defecto el mes que viene
const hoy = new Date()
const mesDestino = ref(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1, 12, 0, 0))

const cambiarMesDestino = (delta: number) => {
  const f = mesDestino.value
  mesDestino.value = new Date(f.getFullYear(), f.getMonth() + delta, 1, 12, 0, 0)
}

const nombreMesDestino = computed(() => {
  const nombre = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(
    mesDestino.value,
  )
  return nombre.charAt(0).toUpperCase() + nombre.slice(1)
})

// Categoría por defecto para líneas sin categoría
const categoriaDefecto = ref('')
const categoriaDefectoFinal = computed(
  () => categoriaDefecto.value || categoriasActivas.value[0]?.nombre || 'Varios',
)

// Lo importado suele ser una previsión: entra como "previsto" y se
// confirma con ✓ desde Home. Si es un extracto, ya está pagado.
const yaPagados = ref(false)

const texto = ref('')
const importando = ref(false)
const importados = ref(0)
const tipoImportado = ref<'gasto' | 'ingreso'>('gasto')

const lineas = computed(() => parsearLineas(texto.value, categoriasActivas.value))
const lineasValidas = computed(() => lineas.value.filter((l) => l.ok))
const lineasConError = computed(() => lineas.value.filter((l) => !l.ok))

const totalAImportar = computed(() =>
  lineasValidas.value.reduce((sum, l) => sum + (l.monto || 0), 0),
)

const iconoDe = (nombreCategoria: string) => {
  const cat = categoriasActivas.value.find((c) => c.nombre === nombreCategoria)
  return getIcono(cat?.icono || 'star')
}

const importar = async () => {
  if (lineasValidas.value.length === 0 || importando.value) return
  importando.value = true

  try {
    await Promise.all(
      lineasValidas.value.map((l) =>
        store.agregarMovimiento(
          l.monto!,
          l.descripcion!,
          l.categoria || categoriaDefectoFinal.value,
          tipo.value,
          esIngreso.value ? 1 : l.cuotas || 1,
          mesDestino.value,
          { estado: yaPagados.value ? 'efectivo' : 'previsto' },
        ),
      ),
    )
    tipoImportado.value = tipo.value
    importados.value = lineasValidas.value.length
    texto.value = ''
  } catch (error) {
    console.error('Error importando movimientos:', error)
    ui.toast(
      'No se pudieron importar todos los movimientos. Revisá el mes destino antes de reintentar.',
      'error',
    )
  } finally {
    importando.value = false
  }
}

const verMesDestino = () => {
  store.irAMes(mesDestino.value)
  router.push('/')
}

const importarMas = () => {
  importados.value = 0
}
</script>

<template>
  <div class="px-5 pt-6 pb-40 bg-gray-50 dark:bg-slate-900 min-h-screen">
    <!-- Header -->
    <header class="flex items-center gap-4 mb-6">
      <button
        @click="router.back()"
        aria-label="Volver"
        class="w-11 h-11 flex items-center justify-center bg-white dark:bg-slate-800 rounded-full border border-gray-200 dark:border-slate-700 shadow-sm text-gray-700 dark:text-slate-300 active:scale-95 transition-transform"
      >
        <ArrowLeft :size="20" />
      </button>
      <div class="flex-1">
        <h1 class="text-2xl font-extrabold text-gray-900 dark:text-slate-100 tracking-tight">
          Importar Movimientos
        </h1>
        <p class="text-sm text-gray-500 dark:text-slate-400 font-medium">
          Pegá tu extracto o previsión y cargalo todo de una vez
        </p>
      </div>
    </header>

    <!-- Toggle Gasto/Ingreso -->
    <div
      class="bg-white dark:bg-slate-800 p-1.5 rounded-full flex shadow-sm border border-gray-100 dark:border-slate-700 mb-4"
    >
      <button
        @click="cambiarTipo('gasto')"
        class="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-bold transition-all"
        :class="
          !esIngreso
            ? 'bg-primario text-white shadow-md'
            : 'text-gray-500 dark:text-slate-400 hover:text-gray-600 dark:hover:text-slate-300'
        "
      >
        <TrendingDown :size="16" />
        Gastos
      </button>
      <button
        @click="cambiarTipo('ingreso')"
        class="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-bold transition-all"
        :class="
          esIngreso
            ? 'bg-positivo text-white shadow-md'
            : 'text-gray-500 dark:text-slate-400 hover:text-gray-600 dark:hover:text-slate-300'
        "
      >
        <TrendingUp :size="16" />
        Ingresos
      </button>
    </div>

    <!-- Estado de éxito -->
    <div v-if="importados > 0" class="flex flex-col items-center justify-center py-16 text-center">
      <div
        class="w-20 h-20 bg-green-100 dark:bg-green-900/60 rounded-full flex items-center justify-center text-green-600 dark:text-green-400 mb-4"
      >
        <CheckCircle2 :size="40" stroke-width="1.5" />
      </div>
      <p class="font-bold text-gray-800 dark:text-slate-200 text-xl">
        ¡{{ importados }} {{ tipoImportado === 'ingreso' ? 'ingresos' : 'gastos' }} importados!
      </p>
      <p class="text-sm text-gray-500 dark:text-slate-400 mt-1 mb-8">
        Quedaron cargados en {{ nombreMesDestino }}.
      </p>

      <div class="flex flex-col gap-3 w-full max-w-xs">
        <button
          @click="verMesDestino"
          class="w-full py-4 bg-primario text-white rounded-2xl font-bold shadow-lg active:scale-95 transition-transform"
        >
          Ver {{ nombreMesDestino }}
        </button>
        <button
          @click="importarMas"
          class="w-full py-4 bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-700 rounded-2xl font-bold shadow-sm active:scale-95 transition-transform"
        >
          Importar más
        </button>
      </div>
    </div>

    <template v-else>
      <!-- Mes destino -->
      <div
        class="flex items-center justify-between p-2 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 mb-4"
      >
        <button
          @click="cambiarMesDestino(-1)"
          class="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-slate-400 hover:text-primario transition-all active:scale-90"
          aria-label="Mes anterior"
        >
          <ChevronLeft :size="24" stroke-width="2.5" />
        </button>

        <div class="flex flex-col items-center">
          <span
            class="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1"
          >
            <Calendar :size="12" /> Mes destino
          </span>
          <span class="text-lg font-extrabold text-gray-800 dark:text-slate-200 tracking-tight">
            {{ nombreMesDestino }}
          </span>
        </div>

        <button
          @click="cambiarMesDestino(1)"
          class="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-slate-400 hover:text-primario transition-all active:scale-90"
          aria-label="Mes siguiente"
        >
          <ChevronRight :size="24" stroke-width="2.5" />
        </button>
      </div>

      <!-- Estado: previsto o ya pagado -->
      <fieldset class="mb-4">
        <legend class="text-sm font-semibold text-gray-700 dark:text-slate-300 mb-2">
          ¿Ya {{ esIngreso ? 'los cobraste' : 'los pagaste' }}?
        </legend>
        <div
          class="bg-white dark:bg-slate-800 p-1 rounded-2xl flex border border-gray-100 dark:border-slate-700"
        >
          <label
            class="flex-1 text-center py-2.5 rounded-xl text-sm font-bold cursor-pointer has-[:checked]:bg-gray-900 has-[:checked]:text-white dark:has-[:checked]:bg-slate-100 dark:has-[:checked]:text-slate-900 text-gray-600 dark:text-slate-300"
          >
            <input v-model="yaPagados" type="radio" :value="false" class="sr-only" />
            No, son previstos
          </label>
          <label
            class="flex-1 text-center py-2.5 rounded-xl text-sm font-bold cursor-pointer has-[:checked]:bg-gray-900 has-[:checked]:text-white dark:has-[:checked]:bg-slate-100 dark:has-[:checked]:text-slate-900 text-gray-600 dark:text-slate-300"
          >
            <input v-model="yaPagados" type="radio" :value="true" class="sr-only" />
            Sí, ya {{ esIngreso ? 'cobrados' : 'pagados' }}
          </label>
        </div>
        <p class="text-xs text-gray-500 dark:text-slate-400 mt-2 px-1">
          {{
            yaPagados
              ? 'Cuentan en el saldo y en lo real del mes.'
              : 'Aparecen en "Por pagar" y los confirmás con ✓ cuando pasen.'
          }}
        </p>
      </fieldset>

      <!-- Textarea -->
      <div
        class="bg-white dark:bg-slate-800 p-4 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm mb-4 focus-within:ring-2 focus-within:ring-primario/5"
      >
        <label
          for="texto-importar"
          class="flex items-center gap-1 text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wide mb-2"
        >
          <ClipboardPaste :size="14" /> Un {{ esIngreso ? 'ingreso' : 'gasto' }} por línea
        </label>
        <textarea
          id="texto-importar"
          v-model="texto"
          rows="7"
          :placeholder="
            esIngreso
              ? 'Sueldo enero 2.820.111 Sueldo\nFreelance proyecto 304.000 Freelance\nReintegro cuentas 80.000'
              : 'Netflix 15000 Servicios\nZapatillas 120.000 Varios 3x\nSúper del mes 85.500,50 Supermercado\nNafta 40000'
          "
          class="w-full text-base font-medium text-gray-800 dark:text-slate-200 placeholder-gray-300 dark:placeholder-slate-600 outline-none resize-y leading-relaxed"
        ></textarea>
      </div>

      <p class="text-xs text-gray-500 dark:text-slate-400 font-medium mb-6 px-1">
        Formato:
        <span class="font-bold text-gray-500 dark:text-slate-400"
          >descripción monto [categoría]{{ esIngreso ? '' : ' [3x]' }}</span
        >
        — la categoría es opcional (se usa la de abajo si falta){{
          esIngreso ? '.' : ' y "3x" divide el monto en cuotas mensuales.'
        }}
      </p>

      <!-- Categoría por defecto -->
      <div
        class="bg-white dark:bg-slate-800 p-4 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm mb-6"
      >
        <label
          class="flex items-center gap-1 text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wide mb-3"
        >
          <Tag :size="14" /> Categoría para líneas sin categoría
        </label>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="cat in categoriasActivas"
            :key="cat.id"
            @click="categoriaDefecto = cat.nombre"
            class="flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-bold transition-all active:scale-95"
            :class="
              categoriaDefectoFinal === cat.nombre
                ? esIngreso
                  ? 'bg-positivo text-white border-positivo shadow-md'
                  : 'bg-primario text-white border-primario shadow-md'
                : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-500'
            "
          >
            <component :is="getIcono(cat.icono)" :size="16" stroke-width="2.5" />
            {{ cat.nombre }}
          </button>
        </div>
      </div>

      <!-- Vista previa -->
      <div v-if="lineas.length > 0" class="mb-6">
        <div class="flex justify-between items-end mb-3">
          <h3 class="text-lg font-bold text-gray-800 dark:text-slate-200">Vista previa</h3>
          <span
            class="text-xs font-medium text-gray-500 dark:text-slate-400 bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border border-gray-100 dark:border-slate-700 shadow-sm"
          >
            {{ lineasValidas.length }} de {{ lineas.length }} ok
          </span>
        </div>

        <div class="space-y-2">
          <!-- Válidas -->
          <div
            v-for="(l, i) in lineasValidas"
            :key="'ok-' + i"
            class="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-sm flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-full bg-gray-50 dark:bg-slate-900 flex items-center justify-center text-gray-600 dark:text-slate-300 border border-gray-100 dark:border-slate-700 shrink-0"
              >
                <component
                  :is="iconoDe(l.categoria || categoriaDefectoFinal)"
                  :size="18"
                  stroke-width="2.5"
                />
              </div>
              <div class="min-w-0">
                <p class="font-bold text-gray-800 dark:text-slate-200 text-sm truncate">
                  {{ l.descripcion }}
                </p>
                <div class="flex items-center gap-1.5 mt-0.5">
                  <span
                    class="text-xs font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide"
                    :class="
                      l.categoria
                        ? 'text-gray-500 dark:text-slate-400 bg-gray-100 dark:bg-slate-700'
                        : 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50'
                    "
                  >
                    {{ l.categoria || categoriaDefectoFinal }}
                  </span>
                  <span
                    v-if="l.cuotas && !esIngreso"
                    class="text-xs font-bold text-blue-500 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded-md"
                  >
                    {{ l.cuotas }} cuotas
                  </span>
                </div>
              </div>
            </div>
            <p
              class="font-extrabold shrink-0"
              :class="
                esIngreso
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-gray-900 dark:text-slate-100'
              "
            >
              {{ esIngreso ? '+' : '' }}${{ formatearDinero(l.monto!) }}
            </p>
          </div>

          <!-- Con error -->
          <div
            v-for="(l, i) in lineasConError"
            :key="'err-' + i"
            class="bg-red-50 dark:bg-red-950/50 p-3 rounded-2xl border border-red-100 dark:border-red-900 flex items-center gap-3"
          >
            <AlertCircle :size="18" class="text-red-400 shrink-0" />
            <div class="min-w-0">
              <p class="font-bold text-red-800 dark:text-red-200 text-sm truncate">{{ l.linea }}</p>
              <p class="text-xs text-red-500 dark:text-red-400">{{ l.error }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Botón importar -->
      <div class="fixed bottom-24 left-0 w-full px-5 z-40">
        <button
          @click="importar"
          :disabled="importando || lineasValidas.length === 0"
          class="w-full py-4 rounded-2xl text-lg font-bold shadow-xl transform transition-all active:scale-95 flex justify-center items-center gap-3 border border-gray-100 dark:border-slate-700"
          :class="
            importando || lineasValidas.length === 0
              ? 'bg-gray-200 dark:bg-slate-700 text-gray-500 dark:text-slate-400 cursor-not-allowed'
              : esIngreso
                ? 'bg-positivo text-white hover:bg-positivo-hover'
                : 'bg-primario text-white hover:bg-primario-hover'
          "
        >
          <Loader2 v-if="importando" class="animate-spin" :size="22" />
          <Upload v-else :size="20" />
          <span>
            {{
              importando
                ? 'Importando...'
                : lineasValidas.length === 0
                  ? `Pegá tus ${esIngreso ? 'ingresos' : 'gastos'} arriba`
                  : `Importar ${lineasValidas.length} ${esIngreso ? 'ingresos' : 'gastos'} ($${formatearDinero(totalAImportar)})`
            }}
          </span>
        </button>
      </div>
    </template>
  </div>
</template>
