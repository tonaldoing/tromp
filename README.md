# Trompocostos

Finanzas personales simples: cargás lo que gastás y cobrás, ponés topes por categoría y seguís tu fondo de ahorro. Hecho por [Feelolab](https://feelolab.com).

© 2026 Feelolab. Todos los derechos reservados.

## Qué hace

- **Previsto y efectivo.** Lo importado entra como previsto; lo confirmás con ✓ cuando lo pagás o cobrás. El balance muestra lo real y lo proyectado, y el saldo de la cuenta solo se mueve con lo efectivo.
- **Ahorro aparte.** Una categoría marcada como de ahorro no cuenta como gasto. Home muestra cuánto separaste en el mes, el fondo en USD hacia la meta y la fecha estimada para llegar.
- **Topes con racha.** Barras con lo pagado lleno y lo previsto rayado, y la cuenta de meses seguidos sin pasarte.
- **Recortes medidos.** Compara cada categoría con tu promedio de antes.
- **Cierre de mes.** Lo que sobró de los topes se puede mandar al ahorro con un toque.
- Importación masiva desde texto, cuotas, exportación del mes en Markdown, modo oscuro y PWA.

Cada persona entra con su cuenta de Google y sus datos quedan en Firestore, bajo `users/{uid}`, visibles solo para ella (ver `firestore.rules`).

## Desarrollo

```sh
npm install
npm run dev
```

```sh
npm run build
```

```sh
npm run lint
```

Deploy: ver `DEPLOY.md`.
