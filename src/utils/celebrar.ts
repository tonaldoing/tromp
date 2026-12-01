// Confeti sutil, sin dependencias: unas 60 piezas que caen desde arriba
// durante ~1,6 s sobre un canvas que se borra solo. Con "reducir movimiento"
// activado no se anima nada (el toast que acompaña alcanza).

const COLORES = ['#059669', '#10b981', '#1e40af', '#f59e0b', '#a7f3d0']

export const celebrar = () => {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:100'
  const dpr = window.devicePixelRatio || 1
  canvas.width = window.innerWidth * dpr
  canvas.height = window.innerHeight * dpr
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  document.body.appendChild(canvas)

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return
  }
  ctx.scale(dpr, dpr)

  const ancho = window.innerWidth
  const piezas = Array.from({ length: 60 }, () => ({
    x: ancho / 2 + (Math.random() - 0.5) * ancho * 0.6,
    y: -10 - Math.random() * 60,
    vx: (Math.random() - 0.5) * 3,
    vy: 2 + Math.random() * 3,
    giro: Math.random() * Math.PI,
    vGiro: (Math.random() - 0.5) * 0.3,
    w: 5 + Math.random() * 4,
    h: 8 + Math.random() * 6,
    color: COLORES[Math.floor(Math.random() * COLORES.length)]!,
  }))

  const duracion = 1600
  const inicio = performance.now()

  const cuadro = (t: number) => {
    const transcurrido = t - inicio
    ctx.clearRect(0, 0, ancho, window.innerHeight)
    ctx.globalAlpha = Math.max(1 - transcurrido / duracion, 0)
    for (const p of piezas) {
      p.x += p.vx
      p.y += p.vy
      p.vy += 0.06
      p.giro += p.vGiro
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.giro)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
      ctx.restore()
    }
    if (transcurrido < duracion) requestAnimationFrame(cuadro)
    else canvas.remove()
  }
  requestAnimationFrame(cuadro)
}
