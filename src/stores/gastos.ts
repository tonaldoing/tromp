import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { db, auth } from '../firebase'
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  Timestamp,
  doc,
  setDoc,
  deleteDoc,
  deleteField,
  getDoc,
  writeBatch,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore'

// --- INTERFACES ---
export interface Categoria {
  id: string
  nombre: string
  icono: string
  tipo: 'gasto' | 'ingreso'
  // Categoría "de ahorro": sus movimientos no cuentan como gasto,
  // se muestran aparte y en verde
  ahorro?: boolean
}

// previsto: cargado pero todavía no pagado/cobrado (ej: lo importado).
// efectivo: ya pasó de verdad. Sin estado = efectivo (datos viejos).
export type EstadoMovimiento = 'previsto' | 'efectivo'

export interface Gasto {
  id: string
  monto: number
  descripcion: string
  fecha: Date
  categoria: string
  tipo: 'gasto' | 'ingreso'
  cuotaActual?: number
  totalCuotas?: number
  estado?: EstadoMovimiento
  // Cuándo se pagó de verdad, si fue en otro mes que el previsto
  fechaPago?: Date
  // Dólares comprados con un movimiento de ahorro
  usd?: number
}

export interface ExtraMovimiento {
  estado?: EstadoMovimiento
  usd?: number
  fechaPago?: Date
}

// Fondo de ahorro en USD: igual que el saldo, se ancla a una fecha
// y se le suman los ahorros confirmados posteriores
export interface AhorroConfig {
  fondoUsd: number
  fecha: Date
  metaUsd: number
  metaMensualUsd: number
}

export const esEfectivo = (g: Gasto) => g.estado !== 'previsto'

// Borrador del formulario de AddView, para no perder lo tipeado
// al navegar a otra pantalla (ej: crear una categoría en el medio)
export interface BorradorMovimiento {
  tipo: 'gasto' | 'ingreso'
  monto: string
  descripcion: string
  categoria: string
  cuotas: number
}

// Ancla del saldo real de la cuenta: el usuario "calibra" con el saldo
// del banco en un momento dado y la app lo proyecta con los movimientos
export interface SaldoAncla {
  saldo: number
  fecha: Date
}

export const useGastosStore = defineStore('gastos', () => {
  // --- ESTADO ---
  const gastos = ref<Gasto[]>([])
  const presupuestosPorMes = ref<Record<string, Record<string, number>>>({})
  const categorias = ref<Categoria[]>([])
  const saldoAncla = ref<SaldoAncla | null>(null)
  const ahorroConfig = ref<AhorroConfig | null>(null)
  // Promedio mensual "de antes" por categoría, para comparar los recortes
  const promedios = ref<Record<string, number>>({})
  const promediosEtiqueta = ref('')
  // Qué se hizo con el sobrante de topes de cada mes cerrado
  const cierres = ref<Record<string, 'ahorrado' | 'descartado'>>({})
  const migracionPrevistosHecha = ref(false)
  const configCargada = ref(false)

  const fechaVisual = ref(new Date())
  const cargando = ref(false)
  const borradorGasto = ref<BorradorMovimiento | null>(null)

  let unsubscribes: Unsubscribe[] = []

  // --- HELPERS ---
  const getUid = () => {
    const uid = auth.currentUser?.uid
    if (!uid) throw new Error('Usuario no autenticado')
    return uid
  }

  const getConfigRef = () => doc(db, `users/${getUid()}/config/general`)

  // Clave de documento de presupuestos para un mes dado ("2026-08")
  const mesKeyDe = (fecha: Date) =>
    `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`

  // Suma meses a una fecha sin que el día desborde al mes siguiente
  // (ej: 31 de enero + 1 mes = 28/29 de febrero, no 3 de marzo)
  const sumarMeses = (fecha: Date, delta: number) => {
    const f = new Date(fecha)
    const dia = f.getDate()
    f.setDate(1)
    f.setMonth(f.getMonth() + delta)
    const ultimoDia = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate()
    f.setDate(Math.min(dia, ultimoDia))
    return f
  }

  // --- INICIALIZAR ---
  const inicializar = async () => {
    const uid = auth.currentUser?.uid
    if (!uid) {
      limpiarDatos()
      return
    }

    // Limpiar suscripciones previas
    unsubscribes.forEach((u) => u())
    unsubscribes = []
    cargando.value = true

    // A. Gastos
    const gastosRef = collection(db, `users/${uid}/gastos`)
    const q = query(gastosRef, orderBy('fecha', 'desc'))
    unsubscribes.push(
      onSnapshot(
        q,
        (snap) => {
          gastos.value = snap.docs.map((d) => {
            const data = d.data()
            return {
              id: d.id,
              ...data,
              fecha: data.fecha.toDate(),
              fechaPago: data.fechaPago ? data.fechaPago.toDate() : undefined,
            }
          }) as Gasto[]
          cargando.value = false
        },
        (error) => {
          console.error('Error escuchando gastos:', error)
          cargando.value = false
        },
      ),
    )

    // B. Configuración (categorías)
    const configRef = doc(db, `users/${uid}/config/general`)
    unsubscribes.push(
      onSnapshot(
        configRef,
        (snap) => {
          if (snap.exists()) {
            const d = snap.data()
            categorias.value = ((d.categorias || []) as Partial<Categoria>[])
              .filter((c): c is Categoria => !!(c && c.nombre && c.id && c.icono))
              .map((c) => ({
                ...c,
                tipo: c.tipo || 'gasto',
              }))

            saldoAncla.value = d.saldoAncla?.fecha
              ? { saldo: d.saldoAncla.saldo as number, fecha: d.saldoAncla.fecha.toDate() }
              : null

            ahorroConfig.value = d.ahorro?.fecha
              ? {
                  fondoUsd: Number(d.ahorro.fondoUsd) || 0,
                  fecha: d.ahorro.fecha.toDate(),
                  metaUsd: Number(d.ahorro.metaUsd) || 0,
                  metaMensualUsd: Number(d.ahorro.metaMensualUsd) || 0,
                }
              : null
            promedios.value = (d.promedios || {}) as Record<string, number>
            promediosEtiqueta.value = (d.promediosEtiqueta || '') as string
            cierres.value = (d.cierres || {}) as Record<string, 'ahorrado' | 'descartado'>
            migracionPrevistosHecha.value = !!d.migracionPrevistos
          }
          configCargada.value = true
        },
        (error) => {
          console.error('Error escuchando configuración:', error)
        },
      ),
    )

    // C. Presupuestos: toda la colección (un doc por mes), para poder
    // calcular rachas y sobrantes de meses anteriores
    unsubscribes.push(
      onSnapshot(
        collection(db, `users/${uid}/presupuestos`),
        (snap) => {
          const porMes: Record<string, Record<string, number>> = {}
          snap.docs.forEach((d) => {
            porMes[d.id] = d.data() as Record<string, number>
          })
          presupuestosPorMes.value = porMes
        },
        (error) => {
          console.error('Error escuchando presupuestos:', error)
        },
      ),
    )
  }

  // Topes del mes visible
  const presupuestos = computed(() => presupuestosPorMes.value[mesKeyDe(fechaVisual.value)] || {})

  // --- LIMPIAR DATOS ---
  const limpiarDatos = () => {
    gastos.value = []
    categorias.value = []
    presupuestosPorMes.value = {}
    saldoAncla.value = null
    ahorroConfig.value = null
    promedios.value = {}
    promediosEtiqueta.value = ''
    cierres.value = {}
    migracionPrevistosHecha.value = false
    configCargada.value = false
    unsubscribes.forEach((u) => u())
    unsubscribes = []
  }

  // ===========================================
  // CATEGORÍAS - CRUD
  // ===========================================

  const categoriasGasto = computed(() => categorias.value.filter((c) => c.tipo === 'gasto'))
  // Categorías de gasto que son gasto de verdad (sin las de ahorro)
  const categoriasConsumo = computed(() => categoriasGasto.value.filter((c) => !c.ahorro))
  const nombresAhorro = computed(
    () => new Set(categoriasGasto.value.filter((c) => c.ahorro).map((c) => c.nombre)),
  )
  const esAhorro = (g: Gasto) => g.tipo === 'gasto' && nombresAhorro.value.has(g.categoria)

  // Marca una única categoría de gasto como "de ahorro" (o ninguna con '')
  const definirCategoriaAhorro = async (nombre: string) => {
    const listaNueva = categorias.value.map((c) => {
      if (c.tipo !== 'gasto') return c
      const resto = { ...c }
      delete resto.ahorro
      return c.nombre === nombre ? { ...resto, ahorro: true } : resto
    })
    await setDoc(getConfigRef(), { categorias: listaNueva }, { merge: true })
  }
  const categoriasIngreso = computed(() => categorias.value.filter((c) => c.tipo === 'ingreso'))

  const agregarCategoria = async (categoria: Categoria) => {
    const existe = categorias.value.some(
      (c) =>
        c?.nombre?.toLowerCase() === categoria.nombre.toLowerCase() && c.tipo === categoria.tipo,
    )
    if (existe) {
      throw new Error('Ya existe una categoría con ese nombre')
    }

    const listaNueva = [...categorias.value, categoria]
    await setDoc(getConfigRef(), { categorias: listaNueva }, { merge: true })
  }

  const editarCategoria = async (categoriaEditada: Categoria) => {
    const listaNueva = categorias.value.map((c) =>
      c.id === categoriaEditada.id ? categoriaEditada : c,
    )
    await setDoc(getConfigRef(), { categorias: listaNueva }, { merge: true })
  }

  const borrarCategoria = async (categoria: Categoria) => {
    const listaNueva = categorias.value.filter((c) => c.id !== categoria.id)
    await setDoc(getConfigRef(), { categorias: listaNueva }, { merge: true })
  }

  // ===========================================
  // PRESUPUESTOS
  // ===========================================

  const getPresupuestosRef = (fecha: Date) =>
    doc(db, `users/${getUid()}/presupuestos/${mesKeyDe(fecha)}`)

  const actualizarPresupuesto = async (categoria: string, monto: number) => {
    await setDoc(getPresupuestosRef(fechaVisual.value), { [categoria]: monto }, { merge: true })
  }

  const borrarPresupuesto = async (categoria: string) => {
    await setDoc(
      getPresupuestosRef(fechaVisual.value),
      { [categoria]: deleteField() },
      { merge: true },
    )
  }

  // Guarda todos los topes del mes visible en una sola escritura
  const guardarPresupuestos = async (valores: Record<string, number>) => {
    await setDoc(getPresupuestosRef(fechaVisual.value), valores, { merge: true })
  }

  // Devuelve false si el mes anterior no tenía presupuestos para copiar
  const copiarPresupuestoMesAnterior = async (): Promise<boolean> => {
    const fechaAnterior = sumarMeses(fechaVisual.value, -1)
    const presuAnteriorSnap = await getDoc(getPresupuestosRef(fechaAnterior))

    if (!presuAnteriorSnap.exists()) return false

    await setDoc(getPresupuestosRef(fechaVisual.value), presuAnteriorSnap.data())
    return true
  }

  // ===========================================
  // GASTOS / MOVIMIENTOS - CRUD
  // ===========================================

  const agregarMovimiento = async (
    monto: number,
    descripcion: string,
    categoria: string,
    tipo: 'gasto' | 'ingreso',
    cuotas: number = 1,
    fechaCustom?: Date,
    extra: ExtraMovimiento = {},
  ) => {
    const uid = getUid()
    const colRef = collection(db, `users/${uid}/gastos`)
    const fechaBase = fechaCustom || fechaVisual.value
    const estado: EstadoMovimiento = extra.estado || 'efectivo'

    if (cuotas <= 1 || tipo === 'ingreso') {
      await addDoc(colRef, {
        monto,
        descripcion,
        categoria,
        tipo,
        estado,
        fecha: Timestamp.fromDate(fechaBase),
        ...(extra.usd ? { usd: extra.usd } : {}),
        ...(extra.fechaPago ? { fechaPago: Timestamp.fromDate(extra.fechaPago) } : {}),
      })
      return
    }

    // Con cuotas: la última absorbe la diferencia de redondeo
    // para que la suma de las cuotas sea exactamente el monto total
    const montoCuota = Number((monto / cuotas).toFixed(2))
    const montoUltimaCuota = Number((monto - montoCuota * (cuotas - 1)).toFixed(2))
    const batchPromises = []

    for (let i = 0; i < cuotas; i++) {
      const fechaCuota = sumarMeses(fechaBase, i)

      batchPromises.push(
        addDoc(colRef, {
          monto: i === cuotas - 1 ? montoUltimaCuota : montoCuota,
          descripcion: `${descripcion} (${i + 1}/${cuotas})`,
          categoria,
          tipo: 'gasto',
          fecha: Timestamp.fromDate(fechaCuota),
          // Las cuotas que vienen todavía no se pagaron
          estado: i === 0 ? estado : 'previsto',
          cuotaActual: i + 1,
          totalCuotas: cuotas,
        }),
      )
    }

    await Promise.all(batchPromises)
  }

  const editarGasto = async (id: string, data: Partial<Gasto>) => {
    const uid = getUid()
    const { fecha, fechaPago, ...resto } = data
    const dataToSave: Record<string, unknown> = { ...resto }
    if (fecha instanceof Date) {
      dataToSave.fecha = Timestamp.fromDate(fecha)
    }
    if (fechaPago instanceof Date) {
      dataToSave.fechaPago = Timestamp.fromDate(fechaPago)
    }
    if ('usd' in data && !data.usd) {
      dataToSave.usd = deleteField()
    }
    await setDoc(doc(db, `users/${uid}/gastos`, id), dataToSave, { merge: true })
  }

  const borrarGasto = async (id: string) => {
    const uid = getUid()
    await deleteDoc(doc(db, `users/${uid}/gastos`, id))
  }

  const getGasto = (id: string) => gastos.value.find((g) => g.id === id)

  // Marca un previsto como efectivo. Si es del mes en curso pasa a la fecha
  // de hoy; si es de otro mes conserva su mes y guarda aparte cuándo se pagó
  // (así no se desarman los totales de ese mes, pero el saldo lo cuenta hoy).
  const confirmarMovimiento = async (id: string, montoReal?: number) => {
    const g = getGasto(id)
    if (!g) return
    const ahora = new Date()
    const cambios: Partial<Gasto> = { estado: 'efectivo' }
    if (montoReal !== undefined && montoReal > 0) cambios.monto = montoReal
    if (mesKeyDe(g.fecha) === mesKeyDe(ahora)) cambios.fecha = ahora
    else cambios.fechaPago = ahora
    await editarGasto(id, cambios)
  }

  // --- Migración única: lo importado antes de existir los estados ---
  // La importación guardaba todo el día 1 a las 12:00:00 en punto; la carga
  // manual usa la hora real. Solo miramos del mes en curso en adelante.
  const candidatosMigracion = computed(() => {
    const hoy = new Date()
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    return gastos.value.filter(
      (g) =>
        !g.estado &&
        g.fecha >= inicioMes &&
        g.fecha.getDate() === 1 &&
        g.fecha.getHours() === 12 &&
        g.fecha.getMinutes() === 0 &&
        g.fecha.getSeconds() === 0 &&
        g.fecha.getMilliseconds() === 0,
    )
  })

  const migrarImportadosAPrevistos = async (marcar: boolean) => {
    const uid = getUid()
    if (marcar) {
      const ids = candidatosMigracion.value.map((g) => g.id)
      for (let i = 0; i < ids.length; i += 400) {
        const batch = writeBatch(db)
        ids.slice(i, i + 400).forEach((id) => {
          batch.update(doc(db, `users/${uid}/gastos`, id), { estado: 'previsto' })
        })
        await batch.commit()
      }
    }
    await setDoc(getConfigRef(), { migracionPrevistos: true }, { merge: true })
    return marcar ? candidatosMigracion.value.length : 0
  }

  // ===========================================
  // NAVEGACIÓN Y UTILIDADES
  // ===========================================

  const cambiarMes = (delta: number) => {
    fechaVisual.value = sumarMeses(fechaVisual.value, delta)
  }

  const irAMes = (fecha: Date) => {
    fechaVisual.value = new Date(fecha)
  }

  const guardarBorrador = (data: BorradorMovimiento) => {
    borradorGasto.value = data
  }

  const consumirBorrador = () => {
    const data = borradorGasto.value
    borradorGasto.value = null
    return data
  }

  const presupuestoConfigurado = computed(() => {
    return Object.keys(presupuestos.value).length > 0
  })

  // ===========================================
  // SALDO DE CUENTA
  // ===========================================

  // Guarda el saldo real del banco AHORA como punto de calibración
  const calibrarSaldo = async (saldoActual: number) => {
    await setDoc(
      getConfigRef(),
      { saldoAncla: { saldo: saldoActual, fecha: Timestamp.now() } },
      { merge: true },
    )
  }

  // Saldo: ancla + neto de los movimientos EFECTIVOS posteriores a la
  // calibración. Los previstos no lo mueven hasta que se confirman.
  const saldoEstimado = computed(() => {
    if (!saldoAncla.value) return null
    const ahora = new Date()
    const neto = gastos.value
      .filter((g) => {
        if (!esEfectivo(g)) return false
        const cuando = g.fechaPago || g.fecha
        return cuando > saldoAncla.value!.fecha && cuando <= ahora
      })
      .reduce((sum, g) => sum + (g.tipo === 'ingreso' ? g.monto : -g.monto), 0)
    return saldoAncla.value.saldo + neto
  })

  // ===========================================
  // COMPUTED / GETTERS
  // ===========================================

  const delMes = (lista: Gasto[], fecha: Date) =>
    lista.filter(
      (g) =>
        g.fecha.getMonth() === fecha.getMonth() && g.fecha.getFullYear() === fecha.getFullYear(),
    )

  const movimientosDelMes = computed(() => delMes(gastos.value, fechaVisual.value))

  // gastosDelMes: consumo (sin ahorro), previstos incluidos = proyectado
  const gastosDelMes = computed(() =>
    movimientosDelMes.value.filter((g) => g.tipo === 'gasto' && !esAhorro(g)),
  )
  const ingresosDelMes = computed(() => movimientosDelMes.value.filter((g) => g.tipo === 'ingreso'))
  const ahorrosDelMes = computed(() => movimientosDelMes.value.filter((g) => esAhorro(g)))

  const suma = (lista: Gasto[]) => lista.reduce((sum, g) => sum + g.monto, 0)
  const sumaEfectiva = (lista: Gasto[]) => suma(lista.filter(esEfectivo))

  const totalGastosDelMes = computed(() => suma(gastosDelMes.value))
  const totalIngresosDelMes = computed(() => suma(ingresosDelMes.value))
  const totalAhorroDelMes = computed(() => suma(ahorrosDelMes.value))

  // Real: solo lo efectivo. Proyectado: todo lo cargado del mes.
  const resumenMes = computed(() => {
    const real = {
      ingresos: sumaEfectiva(ingresosDelMes.value),
      gastos: sumaEfectiva(gastosDelMes.value),
      ahorro: sumaEfectiva(ahorrosDelMes.value),
    }
    const proyectado = {
      ingresos: totalIngresosDelMes.value,
      gastos: totalGastosDelMes.value,
      ahorro: totalAhorroDelMes.value,
    }
    return {
      real: { ...real, libre: real.ingresos - real.gastos - real.ahorro },
      proyectado: {
        ...proyectado,
        libre: proyectado.ingresos - proyectado.gastos - proyectado.ahorro,
      },
    }
  })

  // Ingresos − Gastos − Ahorro (proyectado), para compatibilidad
  const balanceDelMes = computed(() => resumenMes.value.proyectado.libre)

  // Previstos del mes visible, por fecha: "Por pagar / Por cobrar"
  const pendientesDelMes = computed(() =>
    movimientosDelMes.value
      .filter((g) => !esEfectivo(g))
      .sort((a, b) => a.fecha.getTime() - b.fecha.getTime()),
  )

  const gastosPorCategoria = computed(() => {
    const agrupados: Record<string, { total: number; items: Gasto[] }> = {}

    gastosDelMes.value.forEach((gasto) => {
      if (!agrupados[gasto.categoria]) {
        agrupados[gasto.categoria] = { total: 0, items: [] }
      }
      const grupo = agrupados[gasto.categoria]
      if (grupo) {
        grupo.total += gasto.monto
        grupo.items.push(gasto)
      }
    })

    return agrupados
  })

  interface EstadoTope {
    gastado: number
    pagado: number
    previsto: number
    total: number
    porcentaje: number
    porcentajePagado: number
    porcentajePrevisto: number
    restante: number
    excedido: boolean
  }

  const calcularEstadoTopes = (fecha: Date, topes: Record<string, number>) => {
    const estado: Record<string, EstadoTope> = {}
    const gastosMes = delMes(gastos.value, fecha).filter((g) => g.tipo === 'gasto')

    categoriasConsumo.value.forEach((cat) => {
      const deCat = gastosMes.filter((g) => g.categoria === cat.nombre)
      const pagado = sumaEfectiva(deCat)
      const gastado = suma(deCat)
      const previsto = gastado - pagado

      const total = topes[cat.nombre] || 0
      const porcentaje = total > 0 ? (gastado / total) * 100 : 0
      const porcentajePagado = total > 0 ? Math.min((pagado / total) * 100, 100) : 0

      estado[cat.nombre] = {
        gastado,
        pagado,
        previsto,
        total,
        porcentaje: Math.min(porcentaje, 100),
        porcentajePagado,
        porcentajePrevisto: Math.max(Math.min(porcentaje, 100) - porcentajePagado, 0),
        restante: total - gastado,
        excedido: gastado > total && total > 0,
      }
    })

    return estado
  }

  const estadoPresupuesto = computed(() =>
    calcularEstadoTopes(fechaVisual.value, presupuestos.value),
  )

  // ===========================================
  // AHORRO
  // ===========================================

  const ahorrosEfectivos = computed(() => gastos.value.filter((g) => esAhorro(g) && esEfectivo(g)))

  // USD separados en el mes visible (solo lo confirmado)
  const ahorroUsdDelMes = computed(() =>
    ahorrosDelMes.value.filter(esEfectivo).reduce((s, g) => s + (g.usd || 0), 0),
  )

  // Fondo total: el valor de partida + lo ahorrado después de esa fecha
  const fondoTotalUsd = computed(() => {
    if (!ahorroConfig.value) return null
    const desde = ahorroConfig.value.fecha
    const sumado = ahorrosEfectivos.value
      .filter((g) => (g.fechaPago || g.fecha) > desde)
      .reduce((s, g) => s + (g.usd || 0), 0)
    return ahorroConfig.value.fondoUsd + sumado
  })

  // Ritmo de ahorro para estimar cuándo se llega a la meta: la meta mensual
  // si está definida; si no, el promedio de los últimos 3 meses
  const fechaEstimadaMeta = computed(() => {
    const cfg = ahorroConfig.value
    const total = fondoTotalUsd.value
    if (!cfg || total === null || cfg.metaUsd <= 0) return null
    if (total >= cfg.metaUsd) return new Date()
    let ritmo = cfg.metaMensualUsd
    if (ritmo <= 0) {
      const hoy = new Date()
      let s = 0
      for (let i = 1; i <= 3; i++) {
        const f = sumarMeses(hoy, -i)
        s += delMes(ahorrosEfectivos.value, f).reduce((a, g) => a + (g.usd || 0), 0)
      }
      ritmo = s / 3
    }
    if (ritmo <= 0) return null
    const meses = Math.ceil((cfg.metaUsd - total) / ritmo)
    return sumarMeses(new Date(), meses)
  })

  const guardarAhorroConfig = async (cfg: Omit<AhorroConfig, 'fecha'>, reanclar: boolean) => {
    const fecha =
      reanclar || !ahorroConfig.value
        ? Timestamp.now()
        : Timestamp.fromDate(ahorroConfig.value.fecha)
    await setDoc(getConfigRef(), { ahorro: { ...cfg, fecha } }, { merge: true })
  }

  // --- Comparación con el promedio de antes ---
  const guardarPromedios = async (valores: Record<string, number>, etiqueta: string) => {
    // updateDoc reemplaza el mapa entero (merge no dejaría borrar claves)
    await updateDoc(getConfigRef(), { promedios: valores, promediosEtiqueta: etiqueta })
  }

  // Promedio por categoría de los N meses completos que terminan en `hasta`
  const calcularPromediosDesdeDatos = (hasta: Date, meses = 3) => {
    const res: Record<string, number> = {}
    const lista: Date[] = []
    for (let i = meses - 1; i >= 0; i--) lista.push(sumarMeses(hasta, -i))
    categoriasConsumo.value.forEach((cat) => {
      const total = lista.reduce(
        (s, f) =>
          s +
          delMes(gastos.value, f)
            .filter((g) => g.tipo === 'gasto' && g.categoria === cat.nombre)
            .reduce((a, g) => a + g.monto, 0),
        0,
      )
      if (total > 0) res[cat.nombre] = Math.round(total / meses)
    })
    const fmt = (f: Date) =>
      new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(f).replace('.', '')
    const etiqueta = `${fmt(lista[0]!)}–${fmt(lista[lista.length - 1]!)}`
    return { valores: res, etiqueta }
  }

  // Categorías del mes visible que vienen por debajo de su promedio
  const recortes = computed(() =>
    categoriasConsumo.value
      .map((cat) => {
        const antes = promedios.value[cat.nombre] || 0
        const ahora = gastosPorCategoria.value[cat.nombre]?.total || 0
        return { categoria: cat.nombre, icono: cat.icono, antes, ahora, diferencia: antes - ahora }
      })
      .filter((r) => r.antes > 0 && r.diferencia > 0)
      .sort((a, b) => b.diferencia - a.diferencia),
  )

  // --- Racha de meses cumpliendo topes ---
  const mesCumplido = (fecha: Date): boolean | null => {
    const topes = presupuestosPorMes.value[mesKeyDe(fecha)]
    if (!topes || !Object.values(topes).some((v) => v > 0)) return null
    const estado = calcularEstadoTopes(fecha, topes)
    return !Object.values(estado).some((e) => e.excedido)
  }

  // Meses cerrados seguidos (hacia atrás desde el anterior al actual) sin
  // pasarse de ningún tope. El mes en curso suma si todavía no se pasó.
  const racha = computed(() => {
    const hoy = new Date()
    let n = 0
    for (let i = 1; i <= 36; i++) {
      if (mesCumplido(sumarMeses(hoy, -i)) !== true) break
      n++
    }
    const actual = mesCumplido(hoy)
    return { cerrados: n, enCurso: actual === true, cortada: actual === false }
  })

  // --- Sobrante de topes al cerrar el mes ---
  // El mes visible está "cerrado" si ya terminó, o si faltan 3 días o menos
  const mesVisibleCerrando = computed(() => {
    const hoy = new Date()
    const f = fechaVisual.value
    if (mesKeyDe(f) < mesKeyDe(hoy)) return true
    if (mesKeyDe(f) > mesKeyDe(hoy)) return false
    const ultimo = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()
    return ultimo - hoy.getDate() <= 3
  })

  const sobranteDelMes = computed(() => {
    const items = Object.entries(estadoPresupuesto.value)
      .filter(([, e]) => e.total > 0 && e.restante > 0)
      .map(([categoria, e]) => ({ categoria, monto: e.restante }))
      .sort((a, b) => b.monto - a.monto)
    return { total: items.reduce((s, i) => s + i.monto, 0), items }
  })

  const registrarCierre = async (fecha: Date, accion: 'ahorrado' | 'descartado') => {
    await setDoc(getConfigRef(), { cierres: { [mesKeyDe(fecha)]: accion } }, { merge: true })
  }

  const categoriaMasUsada = computed(() => {
    const conteo: Record<string, number> = {}

    gastosDelMes.value.forEach((g) => {
      conteo[g.categoria] = (conteo[g.categoria] || 0) + 1
    })

    let max = 0
    let categoria = ''

    Object.entries(conteo).forEach(([cat, count]) => {
      if (count > max) {
        max = count
        categoria = cat
      }
    })

    return categoria
  })

  // ===========================================
  // RETURN
  // ===========================================

  return {
    // Estado
    gastos,
    presupuestos,
    presupuestosPorMes,
    configCargada,
    categorias,
    cargando,
    fechaVisual,
    borradorGasto,

    // Inicialización
    inicializar,
    limpiarDatos,

    // Categorías
    agregarCategoria,
    editarCategoria,
    borrarCategoria,
    categoriasGasto,
    categoriasIngreso,
    categoriasConsumo,
    esAhorro,
    definirCategoriaAhorro,

    // Presupuestos
    actualizarPresupuesto,
    borrarPresupuesto,
    guardarPresupuestos,
    copiarPresupuestoMesAnterior,
    presupuestoConfigurado,

    // Saldo de cuenta
    saldoAncla,
    saldoEstimado,
    calibrarSaldo,

    // Gastos
    agregarMovimiento,
    editarGasto,
    borrarGasto,
    getGasto,
    confirmarMovimiento,
    candidatosMigracion,
    migracionPrevistosHecha,
    migrarImportadosAPrevistos,

    // Navegación
    cambiarMes,
    irAMes,
    guardarBorrador,
    consumirBorrador,

    // Computed
    movimientosDelMes,
    gastosDelMes,
    ingresosDelMes,
    ahorrosDelMes,
    totalGastosDelMes,
    totalIngresosDelMes,
    totalAhorroDelMes,
    resumenMes,
    pendientesDelMes,
    balanceDelMes,
    gastosPorCategoria,
    estadoPresupuesto,
    categoriaMasUsada,

    // Ahorro y logros
    ahorroConfig,
    ahorroUsdDelMes,
    fondoTotalUsd,
    fechaEstimadaMeta,
    guardarAhorroConfig,
    promedios,
    promediosEtiqueta,
    guardarPromedios,
    calcularPromediosDesdeDatos,
    recortes,
    racha,
    cierres,
    mesVisibleCerrando,
    sobranteDelMes,
    registrarCierre,
    mesKeyDe,
  }
})
