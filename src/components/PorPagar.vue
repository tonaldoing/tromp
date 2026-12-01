<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { useGastosStore, type Gasto } from '../stores/gastos'
import { useUiStore } from '../stores/ui'
import { formatearDinero, formatearMontoInput, limpiarMontoInput } from '../utils/formato'
import { celebrar } from '../utils/celebrar'
import { Check, X } from 'lucide-vue-next'

const store = useGastosStore()
const ui = useUiStore()
const { pendientesDelMes } = storeToRefs(store)

const porPagar = computed(() => pendientesDelMes.value.filter((g) => g.tipo === 'gasto'))
const porCobrar = computed(() => pendientesDelMes.value.filter((g) => g.tipo === 'ingreso'))

const LIMITE = 5
const verTodos = ref(false)

const grupos = computed(() =>
  [
    { titulo: 'Por pagar', items: porPagar.value, verbo: 'pagado' },
    { titulo: 'Por cobrar', items: porCobrar.value, verbo: 'cobrado' },
  ].filter((g) => g.items.length > 0),
)

const totalDe = (items: Gasto[]) => items.reduce((s, g) => s + g.monto, 0)

const dia = (f: Date) =>
  new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' }).format(f)

// --- Ajuste de monto en el momento ---
const editandoId = ref<string | null>(null)
const montoEditado = ref('')
const procesando = ref<string | null>(null)

const empezarAjuste = async (g: Gasto) => {
  editandoId.value = g.id
  montoEditado.value = String(g.monto)
  await nextTick()
  document.getElementById(`ajuste-${g.id}`)?.focus()
}

const onInputMonto = (event: Event) => {
  const input = event.target as HTMLInputElement
  const cleaned = limpiarMontoInput(input.value)
  if (cleaned === null) {
    input.value = formatearMontoInput(montoEditado.value)
    return
  }
  montoEditado.value = cleaned
  input.value = formatearMontoInput(cleaned)
}

const confirmar = async (g: Gasto, verbo: string) => {
  if (procesando.value) return
  const ajustado = editandoId.value === g.id ? Number(montoEditado.value) : undefined
  if (ajustado !== undefined && (!ajustado || isNaN(ajustado))) return
  procesando.value = g.id
  try {
    await store.confirmarMovimiento(g.id, ajustado)
    editandoId.value = null
    if (store.esAhorro(g)) {
      celebrar()
      ui.toast(`Ahorro confirmado: ${g.descripcion}`, 'exito')
    } else {
      ui.toast(`${g.descripcion}: marcado como ${verbo}`, 'exito')
    }
  } catch (error) {
    console.error('Error confirmando movimiento:', error)
    ui.toast('No se pudo confirmar. Revisá tu conexión e intentá de nuevo.', 'error')
  } finally {
    procesando.value = null
  }
}
</script>

<template>
  <section v-if="grupos.length" class="mb-8" aria-label="Movimientos previstos del mes">
    <div v-for="grupo in grupos" :key="grupo.titulo" class="mb-5 last:mb-0">
      <div class="flex justify-between items-baseline mb-2">
        <h3 class="text-lg font-bold text-gray-800 dark:text-slate-200">{{ grupo.titulo }}</h3>
        <span class="text-sm text-gray-500 dark:text-slate-400 tabular-nums">
          {{ grupo.items.length }} · ${{ formatearDinero(totalDe(grupo.items)) }}
        </span>
      </div>

      <ul
        class="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-700"
      >
        <li
          v-for="g in verTodos ? grupo.items : grupo.items.slice(0, LIMITE)"
          :key="g.id"
          class="flex items-center gap-3 pl-4 pr-2 py-2 min-h-[60px]"
        >
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-gray-800 dark:text-slate-200 truncate">
              {{ g.descripcion }}
            </p>
            <p class="text-xs text-gray-500 dark:text-slate-400">
              {{ dia(g.fecha) }} · {{ g.categoria }}
            </p>
          </div>

          <!-- Monto: tocándolo se ajusta antes de confirmar -->
          <div v-if="editandoId === g.id" class="flex items-center gap-1">
            <label :for="`ajuste-${g.id}`" class="sr-only">Monto real de {{ g.descripcion }}</label>
            <span class="text-gray-500 dark:text-slate-400">$</span>
            <input
              :id="`ajuste-${g.id}`"
              :value="formatearMontoInput(montoEditado)"
              @input="onInputMonto"
              @keyup.enter="confirmar(g, grupo.verbo)"
              @keyup.esc="editandoId = null"
              type="text"
              inputmode="decimal"
              class="w-24 text-right font-bold bg-gray-50 dark:bg-slate-900 rounded-lg px-2 py-1.5 text-base text-gray-900 dark:text-slate-100 tabular-nums"
            />
            <button
              @click="editandoId = null"
              :aria-label="`Cancelar ajuste de ${g.descripcion}`"
              class="w-9 h-11 flex items-center justify-center text-gray-500 dark:text-slate-400"
            >
              <X :size="16" />
            </button>
          </div>
          <button
            v-else
            @click="empezarAjuste(g)"
            :aria-label="`Ajustar monto de ${g.descripcion}`"
            class="font-bold tabular-nums text-gray-900 dark:text-slate-100 px-2 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700"
          >
            {{ g.tipo === 'ingreso' ? '+' : '' }}${{ formatearDinero(g.monto) }}
          </button>

          <button
            @click="confirmar(g, grupo.verbo)"
            :disabled="procesando === g.id"
            :aria-label="`Marcar como ${grupo.verbo}: ${g.descripcion}`"
            class="w-11 h-11 shrink-0 flex items-center justify-center rounded-full border-2 border-gray-200 dark:border-slate-600 text-gray-400 dark:text-slate-500 hover:border-positivo hover:text-positivo active:bg-positivo active:text-white active:border-positivo transition-colors disabled:opacity-50"
          >
            <Check :size="18" stroke-width="3" />
          </button>
        </li>
      </ul>

      <button
        v-if="grupo.items.length > LIMITE"
        @click="verTodos = !verTodos"
        class="mt-2 text-sm font-bold text-primario dark:text-blue-300 py-2"
      >
        {{ verTodos ? 'Ver menos' : `Ver los ${grupo.items.length}` }}
      </button>
    </div>
    <p class="text-xs text-gray-500 dark:text-slate-400 mt-2">
      Tocá el monto si el real fue otro, y ✓ cuando lo pagues o cobres.
    </p>
  </section>
</template>
