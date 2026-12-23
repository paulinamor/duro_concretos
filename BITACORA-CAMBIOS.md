# Bitácora de Cambios — Duro Concretos ERP

> Registro de modificaciones para justificación de horas de mantenimiento.
> Categorías: 🐛 Bug/Error · ✨ Mejora · 🔧 Ajuste

---

## v2.2.19 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | 🐛 | `lib/samsaraUnidades.ts` (nuevo), `transporte/flota-en-vivo/page.tsx`, `transporte/programacion-live/page.tsx` | Unidades que Samsara renombra como "Deactivated, Previously paired with gateway…" (equipo GPS retirado) ya no aparecen en el mapa, la lista ni los contadores (inflaban "Detenidos") | 0.5 |
| 2 | ✨ | `lib/agruparMarcadores.ts` (nuevo), `components/FlotaMap.tsx` | Agrupamiento de unidades cercanas en un círculo con el número (borde verde si alguna va en ruta); clic acerca el mapa, o lista los nombres si están en el mismo punto; la unidad seleccionada nunca se agrupa; a zoom 16 o más se ven todas separadas. Sin librerías nuevas | 1.5 |
| 3 | 🔧 | `test-mapa.ts`, `e2e-mapa.mjs` (locales) | 10 pruebas de lógica + E2E de 11 verificaciones con Google Maps y Samsara simulado | 0.75 |

**Nota:** el letrero "For development purposes only" del mapa en producción es de configuración de Google Cloud (facturación / API / restricciones de la clave `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`), no de código.

---

## v2.2.18 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | 🐛 | `components/ErrorCaptureProvider.tsx` | **Red de seguridad de errores:** 39 guardados del sistema usan `try/finally` sin `catch`; si fallaban, el usuario no se enteraba. Ahora un fallo tras una acción del usuario muestra "La acción no se completó" con la causa en palabras simples (permisos, sin conexión, dato inválido). Las cargas de fondo y las peticiones canceladas no alarman | 1.0 |
| 2 | 🐛 | `crm/clientes/page.tsx` | "Cartera anual" mostraba **$NaNM** si algún cliente no tenía compras del año; la lista se actualizaba antes de confirmar el guardado (si fallaba, se veían cambios no guardados) | 0.5 |
| 3 | 🐛 | `components/finanzas/SatAccountsPage.tsx` | Totales de CxC/CxP protegidos contra registros sin monto (evita NaN); resumen de facturación apilado en celular (las cifras se cortaban) | 0.5 |
| 4 | 🐛 | `perfil/page.tsx`, `lib/usePlantaSync.ts`, `components/PlantaFilter.tsx`, `ventas/recibos-concreto/page.tsx`, `lib/auth.ts` | Desajuste de hidratación (servidor vs navegador) al leer sesión/planta en el primer render. Nuevo hook `useActivePlanta()` | 0.75 |
| 5 | 🐛 | `ventas/obras/page.tsx` | Lista agrupada por cliente sin `key` (React podía mezclar filas al filtrar) | 0.1 |
| 6 | 🔧 | `components/PlantaRequired.tsx` | En celular el aviso "Selecciona Allende o Pesquería" se aplastaba y empujaba botones fuera de pantalla; ahora es un ícono que explica al tocarlo (escritorio sin cambio) | 0.5 |
| 7 | 🔧 | `components/KPICard.tsx`, `reportes/page.tsx` | Cifras de tarjetas cortadas en celular ("$65,…", "$69,400.("): ícono arriba y tamaño adaptable | 0.5 |
| 8 | 🔧 | `transporte/flota-en-vivo/page.tsx`, `transporte/operadores/page.tsx`, `facturacion/page.tsx` | Flota en vivo: lista y mapa se apilan en celular (el mapa quedaba de ~60 px); botones "Nuevo empleado" y "Emitir CFDI" ya no se salen de la pantalla | 0.5 |
| 9 | 🔧 | `e2e-recorrido.mjs`, `e2e-captura.mjs`, `e2e-red-errores.mjs` (locales) | Recorrido automático de las 47 pantallas en celular y escritorio (errores JS, desbordes, controles inalcanzables) y prueba de la red de errores | 1.5 |

---

## v2.2.17 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | ✨ | `lib/cuentaCliente.ts` (nuevo) | **Cálculo de la cuenta del cliente con las reglas de Cobros**: resumen (compras, pagos, saldo), movimientos, periodo con saldo corrido y antigüedad de saldos (PEPS). Idéntico a Cobros en 5,000 casos aleatorios | 2.0 |
| 2 | ✨ | `finanzas/estado-cuenta-clientes/page.tsx` | **Estado de cuenta jala lo mismo que Cobros:** pedidos, pagos y recibos de todas las plantas (antes usaba CxC + montoPagado filtrado por planta y no coincidía) | 1.0 |
| 3 | ✨ | `finanzas/estado-cuenta-clientes/page.tsx` | Rediseño: lista de clientes con saldo y buscador; ficha del cliente (RFC, contacto, crédito); resumen igual a Cobros; antigüedad de saldos (corriente, 1-30, 31-60, 61-90, +90 con días de crédito); periodos (este mes, mes anterior, 3 meses, año, todo, personalizado); tabla con saldo inicial, saldo corrido, planta, filtros y búsqueda; aviso de movimientos posteriores al corte | 3.0 |
| 4 | ✨ | `lib/estadoCuentaPdf.ts` (nuevo) | PDF vectorial profesional (antes era una imagen de la pantalla cortada en páginas): encabezado de empresa, cliente, resumen, antigüedad, tabla paginada con encabezado repetido, "Página X de Y", instrucciones de pago. Exportación a Excel | 2.0 |
| 5 | 🔧 | `finanzas/cobros/page.tsx` | **Cobros sin cambios** (es la referencia). Estado de cuenta replica sus reglas exactas, incluidos recibos cancelados y "Cobrado" = anticipos en clientes de solo recibos | 0.25 |
| 6 | 🔧 | `test-cuenta-cliente.ts`, `e2e-estado-cuenta.mjs` (locales) | 29 pruebas de lógica + E2E de 28 verificaciones que comparan Estado de cuenta contra Cobros | 1.5 |

---

## v2.2.16 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | ✨ | `lib/crmClientes.ts`, `crm/clientes/page.tsx` | **Varias razones sociales por cliente:** sección "Otras razones sociales" (razón, RFC, régimen, CP, uso CFDI, correo). Valida nombre y RFC obligatorios, longitud de RFC, RFC repetido en el mismo cliente o en otro cliente. Se muestran en el detalle y se conservan al fusionar duplicados | 2.0 |
| 2 | ✨ | `facturacion/page.tsx` | Al facturar, si el cliente tiene varias razones sociales aparece "Facturar a" para elegir; la búsqueda por RFC también encuentra razones adicionales | 1.0 |
| 3 | ✨ | `lib/concreteReceipts.ts`, `ventas/recibos-concreto/page.tsx` | **Recibo jala el recibo anterior del cliente:** productos (resistencia, suministro, precio), bomba, precio de m³ vacíos, aditivos y extras; deja en blanco m³ y cantidades; no copia anticipo, nota ni firma. Aviso con "Deshacer". Si ya hay datos capturados no los pisa y ofrece "Cargar sus precios y extras". Al elegir resistencia llena el último precio usado para ese cliente | 2.0 |
| 4 | ✨ | `lib/facturacionRemisiones.ts`, `facturacion/page.tsx` | **Varias remisiones en una factura:** selector de remisiones sin facturar (mismo cliente), un concepto por remisión + extras como conceptos; precio unitario exacto para que el importe cuadre con el monto | 2.5 |
| 5 | ✨ | `facturacion/page.tsx`, `ventas/remisiones/page.tsx` | Al timbrar, cada remisión queda marcada con la factura (`facturaUuid`, `facturaFolio`) y el CFDI guarda `remisionIds`; ya no aparecen para volver a facturar. Remisiones muestra "Facturada A-77"; admin puede quitar la marca si la factura se canceló | 1.0 |
| 6 | 🔧 | `test-tres-funciones.ts`, `e2e-tres.mjs` (locales) | 38 pruebas de lógica + E2E de 47 verificaciones (Facturama simulado) | 2.0 |

---

## v2.2.15 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | ✨ | `components/finanzas/SatAccountsPage.tsx` | **CxC/CxP tipo Excel — selección:** casillas por fila, seleccionar todo lo visible, Shift+clic para rangos y barra con suma de total y saldo de lo seleccionado | 1.0 |
| 2 | ✨ | `components/finanzas/SatAccountsPage.tsx` | **Filtro por columna** (▽ en encabezado) con buscador, conteo por valor y "Quitar filtro"; se combina con los filtros de arriba; KPIs y exportación lo respetan. Columnas: Estado SAT, Tipo, Mes, Serie, RFC, Nombre, Forma de pago, COSEC. TC, Categoría | 1.5 |
| 3 | ✨ | `components/finanzas/SatAccountsPage.tsx` | **Ordenar por columna** (clic en encabezado: asc → desc → sin orden); al ordenar por otra columna la tabla se muestra sin agrupar por mes | 0.5 |
| 4 | ✨ | `components/finanzas/SatAccountsPage.tsx` | **Marcar varias como cobradas/pagadas:** registra un abono por el saldo de cada factura con fecha, método, banco y referencia; excluye canceladas, notas de crédito, complementos y liquidadas (y lo informa). Usa la misma función que el cobro individual (sincroniza la programación ligada) | 1.5 |
| 5 | ✨ | `components/finanzas/SatAccountsPage.tsx` | Acciones masivas: revertir último cobro/pago, asignar categoría (CxP), exportar selección. Las acciones solo aplican a filas visibles | 1.0 |
| 6 | 🔧 | `components/finanzas/SatAccountsPage.tsx` | Encabezado fijo al hacer scroll, botón "Limpiar filtros" | 0.25 |
| 7 | 🐛 | `components/finanzas/SatAccountsPage.tsx` | Al revertir o editar un cobro/pago, el `status` guardado se calculaba con los abonos anteriores (quedaba "Pagado" con $0 cobrado). Ahora usa los abonos nuevos | 0.25 |
| 8 | 🔧 | `e2e-cuentas.mjs` (local) | E2E Playwright de CxC/CxP: 44 verificaciones | 1.5 |

---

## v2.2.14 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | ✨ | `lib/programacionTotales.ts` (nuevo) | Fórmula única del total para Ventas y Transporte (antes cada módulo tenía la suya y daban montos distintos) | 0.75 |
| 2 | 🐛 | `transporte/programacion`, `ventas/remisiones` | **Permisos OC es cargo fijo:** Transporte y Remisiones lo multiplicaban por m³ (30 m³ × $500 = $15,000 en vez de $500) | 0.5 |
| 3 | ✨ | `ventas/programacion`, `transporte/programacion` | **M³ con bomba** (opcional): el precio de bomba aplica solo a esos m³ cuando el final del colado se tira directo. Vacío = todos | 0.75 |
| 4 | ✨ | `ventas/programacion`, `transporte/programacion` | **M³ con acelerante** (opcional): el $ Lto Acelr aplica solo a esos m³ (ej. "los primeros 7 de 14"). Vacío = todos | 0.5 |
| 5 | ✨ | `ventas/programacion`, `transporte/programacion` | **M³ solicitados y entregados por separado:** nuevo campo `m3Solicitados` (lo que pidió el cliente, nunca se sobrescribe); `m3Totales` = m³ reales (suma de choferes o solicitados si aún no hay entregas). Transporte muestra ambos; Ventas muestra "14 m³ · entregados 7"; exportaciones con ambas columnas | 1.25 |
| 6 | 🐛 | `transporte/programacion/page.tsx` | SGP recibía ajuste de cantidad al asignar el primer camión (p. ej. 30 → 7 m³). Ahora SGP siempre usa los m³ solicitados | 0.25 |
| 7 | 🔧 | `transporte/programacion/page.tsx` | El recálculo automático al abrir Transporte ya no reescribe totales existentes; solo llena los que faltan | 0.25 |
| 8 | 🔧 | `ventas/programacion`, `transporte/programacion` | Validación: m³ con bomba / con acelerante no pueden exceder los m³ solicitados | 0.25 |
| 9 | 🔧 | `test-totales.ts`, `e2e-programacion.mjs` | 26 pruebas de la fórmula + E2E ampliado a 63 verificaciones (pedido mixto 14 m³, entrega parcial, SGP) | 1.25 |

---

## v2.2.13 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | **M³ vacíos, $ M³ vacío y tiempo extra no pasaban de Ventas a Transporte:** cada módulo usaba otro nombre de campo (`precioM3Vacios`/`precioM3Vacio`, `tiempoExtraCosto`/`tiempoExtraDescarga`). Transporte normaliza al cargar (tabla, Excel, exportación, drawer y totales) y guarda ambos nombres | 1.0 |
| 2 | ✨ | `app/(dashboard)/ventas/programacion/page.tsx` | Selector **Operador de bomba** (solo con Bomba; lista operadores activos con puesto OPERADOR). Se limpia al cambiar a Directo/Maquila. Mismo campo `operadorBomba` que Transporte | 0.75 |
| 3 | ✨ | `app/(dashboard)/ventas/programacion/page.tsx` | Campo **$ Lto Acelr (por m³)** en Extras, vinculado a `ltoAcelr` de Transporte y sumado al total por m³ (antes se guardaba `null` fijo) | 0.5 |
| 4 | 🔧 | `app/(dashboard)/ventas/programacion/page.tsx` | Ventas guarda vacíos y tiempo extra con ambos nombres de campo; historial registra cambios de vacíos, tiempo extra, acelerante y operador | 0.25 |
| 5 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | `handleEntregarDirecto` (botón "Marcar entregado") tenía `try/finally` sin `catch`: si fallaba no avisaba. Agregado toast de error | 0.1 |
| 6 | 🔧 | `lib/firebase.ts` | Puertos del emulador configurables por variable de entorno (sin efecto en producción) | 0.1 |
| 7 | 🔧 | `e2e-programacion.mjs` | Prueba E2E Playwright (50 verificaciones) Ventas ↔ Transporte contra emulador aislado, con SGP simulado y bloqueo de servidores reales | 1.5 |

---

## v2.2.12 — 2026-12-23

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | **M3 se borraban al editar:** el drawer recalculaba `m3Totales` como suma de m3 de choferes; sin choferes (o sin m3 capturados) guardaba `null` y también borraba el `total`. Ahora conserva los m3 solicitados en Ventas si los choferes no tienen m3. Etiqueta muestra "(solicitado)" o "(suma choferes)" | 1.0 |
| 2 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | **Abonos borrados al editar:** `montoPagado` (escrito por Cobros) se ponía en `null` si "Pagado" no era "Parcial". Ahora se conserva | 0.5 |
| 3 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | Respuesta de SGP reescribía el pedido completo con copia vieja (revertía ediciones hechas mientras tanto). Ahora solo escribe campos SGP | 0.5 |
| 4 | 🐛 | `app/(dashboard)/transporte/programacion/page.tsx` | Marcar Entregado (2 lugares), enviar a CxC y migración de totales escribían el pedido completo; ahora son escrituras parciales. La migración ya no puede cambiar la planta del pedido | 0.5 |
| 5 | 🐛 | `app/(dashboard)/ventas/programacion/page.tsx` | Cierre como Entregado y asignación de folio retroactivo: escrituras parciales en lugar de pedido completo | 0.25 |
| 6 | 🐛 | `lib/firebase.ts` | `ignoreUndefinedProperties: true` — cualquier guardado con un campo `undefined` fallaba completo (ej. Entregado sin notas) | 0.25 |
| 7 | 🔧 | `test-programacion-m3.mjs` | Suite de regresión en emulador (16 pruebas) que reproduce cada bug y valida el fix | 0.75 |

---

## v2.2.11 — 2026-12-18

| # | Tipo | Archivo | Descripción | Hrs |
|---|------|---------|-------------|-----|
| 1 | ✨ | `app/globals.css` | Hover oscuro universal en todos los botones (`brightness(0.88)`), cursor-pointer global, transición y efecto de press (`scale(0.97)`) para look profesional — sin editar archivos individuales | 1.0 |

---

## Diciembre 2026

### 2026-12-18 (sesión 08-j) — 🔧 Drawers: eliminar cierre accidental con clic en backdrop

#### 🔧 Ajuste — backdrop de drawers/modales ya no cierra al hacer clic fuera
- **Archivos afectados (21 módulos):** `crm/clientes`, `crm/pipeline`, `efectivo`, `facturacion`, `finanzas/cobros`, `operaciones/caja-chica`, `operaciones/efectivo`, `operaciones/inventario`, `recursos-humanos/nomina`, `soporte`, `transporte/diesel`, `transporte/mantenimiento`, `transporte/operadores`, `transporte/programacion`, `transporte/seguros`, `ventas/productos`, `ventas/programacion`, `ventas/remisiones`, `components/SupportFloatingButton`, `components/finanzas/SatAccountsPage`
- **Descripción:** Removido `onClick={onClose}` de todos los elementos backdrop (overlay oscuro detrás de drawers y modales). El drawer ahora solo cierra con el botón X o "Cancelar" explícito — no hay pérdida accidental de datos capturados. Sidebar y DevTools conservan su comportamiento (sin formularios).
- **Versión:** 2.2.9 → 2.2.10
- **Horas estimadas:** 0.5 hr

---

### 2026-12-18 (sesión 08-i) — 🐛 Audit completo: caja-chica sin planta + transporte error silencioso

#### 🐛 Bug — caja-chica no guardaba campo `planta` en gastos nuevos
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** `newGasto` se construía sin el campo `planta`, por lo que al filtrar por planta los gastos nuevos no aparecían en ninguna vista. Añadido `planta: getCapturePlanta()` y el import correspondiente. Retrocompatible: gastos viejos sin campo `planta` simplemente no matchean el filtro (no crashean). Versión: 2.2.8 → 2.2.9
- **Horas estimadas:** 0.25 hr

#### 🐛 Bug — transporte/programacion `handleEntregado` sin catch
- **Archivo:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** `handleEntregado` tenía `try/finally` sin `catch`. Si Firestore fallaba al marcar la programación como "Entregado", el modal se cerraba silenciosamente y el usuario no sabía que la operación había fallado. Añadido `catch` que dispara toast de error. Versión: 2.2.9 → 2.2.9 (en mismo batch)
- **Horas estimadas:** 0.25 hr

### 2026-12-18 (sesión 08-h) — 🐛 Planta activa: módulos no se actualizaban al cambiar planta

#### 🐛 Bug — datos desactualizados al cambiar de Allende ↔ Pesquería ↔ Todas
- **Archivos:** `lib/usePlantaSync.ts` (nuevo hook), `dashboard/page.tsx`, `finanzas/cobros/page.tsx`, `operaciones/caja-chica/page.tsx`, `ventas/remisiones/page.tsx`, `transporte/mantenimiento/page.tsx`, `transporte/operadores/page.tsx`, `transporte/programacion/page.tsx`
- **Descripción:** 7 módulos cargaban datos en un `useEffect(fn, [])` (solo al montar) y nunca se re-ejecutaban al cambiar planta. Creado hook `usePlantaSync()` que devuelve un `syncKey` counter que se incrementa en cada evento `duro:session-updated`. Añadido `const syncKey = usePlantaSync()` a cada módulo y `[syncKey]` a la dependencia del useEffect principal. Los módulos que usan `useCollection`/`useCollectionWithLoading` ya manejaban esto internamente. Versión: 2.2.7 → 2.2.8
- **Horas estimadas:** 1 hr

### 2026-12-18 (sesión 08-g) — 🐛 Soporte: catch faltante en handleSave causaba error silencioso

#### 🐛 Bug — ticket no se guardaba y botón regresaba sin mensaje de error
- **Archivo:** `app/(dashboard)/soporte/page.tsx`
- **Descripción:** `handleSave` tenía `try/finally` sin `catch`. Si Firestore o Storage fallaban, la excepción se propagaba silenciosamente: el botón regresaba a "Enviar ticket" pero sin ningún mensaje de error para el usuario (o mostraba el error genérico del browser en consola). Tres correcciones: (1) `catch` que llama `setError("Error al guardar el ticket. Intenta de nuevo.")`, (2) `setError("")` al inicio para limpiar errores previos antes de intentar, (3) `uploadAttachments` envuelta en su propio try/catch — si las imágenes fallan, el ticket se guarda sin adjuntos en lugar de abortar todo. Validado con 40/40 pruebas en emulador. Versión: 2.2.6 → 2.2.7
- **Horas estimadas:** 0.5 hr

### 2026-12-18 (sesión 08-f) — ✨ FotoUpload: componente universal de subida de fotos

#### ✨ Mejora — subir fotos con Ctrl+V, drag-and-drop y clic en todos los módulos
- **Archivos:** `components/FotoUpload.tsx` (nuevo), `ventas/remisiones/page.tsx`, `operaciones/caja-chica/page.tsx`, `soporte/page.tsx`, `transporte/mantenimiento/page.tsx`, `transporte/operadores/page.tsx`
- **Descripción:** Creado componente reutilizable `FotoUpload` con 3 métodos de subida: (1) pegar screenshot con Ctrl+V/Cmd+V desde el portapapeles, (2) arrastrar y soltar, (3) clic para abrir explorador. Aplicado en todos los módulos donde se sube foto. `seguros` conserva su propio uploader ya que acepta múltiples tipos de archivo (PDF, DOC, XLS) no solo imágenes. Versión: 2.2.5 → 2.2.6
- **Horas estimadas:** 1.5 hr

### 2026-12-18 (sesión 08-e) — ✨ Mobile: audit completo de responsividad en todos los módulos

#### ✨ Mejora — grids rígidos y tablas sin scroll corregidos en 10 módulos
- **Archivos:** `dashboard/page.tsx`, `facturacion/page.tsx`, `finanzas/cobros/page.tsx`, `finanzas/import-cxp/page.tsx`, `transporte/programacion-live/page.tsx`, `transporte/mantenimiento/page.tsx`, `configuracion/sat-descarga/page.tsx`, `ventas/remisiones/page.tsx`
- **Descripción:** Audit de los 32 módulos del dashboard. Problemas corregidos: (1) `grid-cols-3/4` sin breakpoints en hero KPIs, grids de stats y formularios → `grid-cols-1 sm:grid-cols-3` / `grid-cols-2 sm:grid-cols-4`; (2) tabla de historial cronológico en mantenimiento sin `overflow-x-auto` → agregado con `min-w-[700px]`; (3) preview de PDF en remisiones sin `overflow-x-auto` → agregado. Módulos ya OK: ventas/programacion, transporte/programacion, transporte/viajes, operaciones/efectivo, crm/clientes, soporte, transporte/operadores, transporte/seguros, transporte/unidades, transporte/diesel, operaciones/caja-chica, finanzas/cobros (ya corregido en 08-c), finanzas/cxc, finanzas/cxp, crm/pipeline, ventas/obras, ventas/productos, recursos-humanos, reportes, automatizaciones, perfil, configuracion, transporte/flota-en-vivo, transporte/geocercas. Versión: 2.2.4 → 2.2.5
- **Horas estimadas:** 2 hr

### 2026-12-18 (sesión 08-d) — ✨ Sidebar: indicador PLANTA ACTIVA prominente

#### ✨ Mejora — card de planta activa visible similar a "Sucursal activa" de Wansoft
- **Archivo:** `components/Sidebar.tsx`
- **Descripción:** El selector de planta era 3 botones pequeños sin jerarquía visual. Rediseñado como card con borde, label "PLANTA ACTIVA", indicador pulsante de estado "En línea", y para usuarios con planta fija muestra card rojo con la planta asignada. Versión: 2.2.3 → 2.2.4
- **Horas estimadas:** 0.5 hr

### 2026-12-18 (sesión 08-c) — 🐛 Cobros: saldo incorrecto en clientes con colados multi-planta

#### 🐛 Bug — mismo pago aparecía en Allende y Pesquería duplicando el cobro
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Cuando un cliente tenía programaciones en dos plantas (ej. un colado cuyos camiones vinieron de Allende y Pesquería), el recibo de anticipo (cuentaRecibos, sin filtro de planta) se restaba de cada planta por separado, mostrando saldo incorrecto en ambas. Fix: `loadCuentaCliente` ahora carga programaciones y pagos de TODAS las plantas en paralelo (`cuentaAllProgs`, `cuentaAllPagos`). Los cálculos de COMPRAS/PAGOS/SALDO usan datos consolidados. El tab Programaciones ahora muestra todas las plantas con columna Planta visible. Versión: 2.2.2 → 2.2.3
- **Horas estimadas:** 1.5 hr

### 2026-12-18 (sesión 08-b) — 🐛 SGP: endpoint IP privada → dominio público

#### 🐛 Bug — crear-pedido retornaba 502 Bad Gateway en producción
- **Archivo:** `lib/sgp.ts`
- **Descripción:** El endpoint de SGP estaba hardcodeado con IP interna `100.115.105.16` (CGNAT/no routable desde internet). Vercel no puede alcanzar esa IP, causando "fetch failed" → 502. Revertido al dominio público original `sybil.com.mx:9000`. Versión: 2.2.1 → 2.2.2
- **Horas estimadas:** 0.5 hr

### 2026-12-16 (sesión 08-a) — 🐛 SAT Descarga: corregir "Invalid Date" y sort roto

#### 🐛 Bug — fmtDate no manejaba ISO string
- **Archivo:** `app/(dashboard)/configuracion/sat-descarga/page.tsx`
- **Descripción:** `solicitadoEn` se guarda como ISO string (`new Date().toISOString()`) pero `fmtDate` esperaba `{ seconds: number }`. El resultado era "Invalid Date" en el historial. Se corrigió `fmtDate` para manejar ambos tipos. Se agregó `getTs()` helper para el sort. Se corrigió el sort del historial que usaba `.seconds` undefined. Se agregó validación de fecha futura antes de solicitar al SAT. Se reemplazó el botón "Verificar" deshabilitado por un hint en amber cuando no hay contraseña. 31/31 tests en emulador. Versión: 2.2.0 → 2.2.1
- **Horas estimadas:** 1 hr

### 2026-12-08 (sesión 06-a) — ✨ Remisiones: adjuntar foto a cada remisión

#### ✨ Mejora — foto anclada a la remisión
- **Archivo:** `app/(dashboard)/ventas/remisiones/page.tsx`
- **Descripción:** Se agregó la capacidad de adjuntar una foto (comprovante físico de entrega) a cada remisión. Cambios: (1) `fotoRemision?: string` añadido a la interfaz `RemisionDespacho`; (2) función `comprimirImagen` duplicada de caja-chica (canvas base64, maxDim=1200, quality=0.72); (3) botón `Camera` en cada fila de la tabla — se tinta en teal con punto indicador si ya tiene foto; (4) modal `FotoRemisionModal` inline con vista de la foto actual, botón "Reemplazar foto", botón "Eliminar", y drop-zone para subir nueva foto con `capture="environment"` para cámara móvil; (5) `handleSaveFoto` y `handleRemoveFoto` que persisten en Firestore via `upsertDocument`. Las fotos se almacenan como base64 directamente en el documento de Firestore (sin Firebase Storage). Probado con 18/18 tests en emulador. Versión: 2.1.0 → 2.2.0
- **Horas estimadas:** 1.5 hr

---

### 2026-12-05 (sesión 05-a) — ✨ Selector de planta: consistencia en todos los módulos

#### ✨ Mejora — PlantaRequired en módulos que guardan registros con planta
- **Archivos:**
  - `app/(dashboard)/ventas/productos/page.tsx`
  - `app/(dashboard)/facturacion/page.tsx`
  - `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Auditoría completa de los 47 módulos del ERP respecto al selector de planta. Se identificaron los módulos que guardan datos con planta via `withPlantaTag` pero no tenían un gate visual. Se agregó `PlantaRequired` al botón de guardado en 3 módulos: "Nuevo producto" (ventas/productos), "Emitir CFDI" (facturacion), "Registrar pago" (finanzas/cobros). En cobros: el gate está en el botón de guardado final (NuevoPagoView) y no en el botón de navegación, además se unificó el label de "Crear Pago" a "Registrar pago" para consistencia. Cuando plantaActiva="Todas", el botón queda deshabilitado y se muestra un banner ámbar. El selector global en el header cubre todos los módulos de solo lectura. Versión: 2.0.4 → 2.1.0
- **Horas estimadas:** 2.0 hr

---

### 2026-12-04 (sesión 04-g) — ✨ Caja Chica: nuevas categorías "Gastos Varios" y "Materias Primas"

#### ✨ Mejora — categorías disponibles en el formulario de gasto
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Agregadas las categorías "Gastos Varios" y "Materias Primas" al selector del drawer de registro de gasto. Versión: 2.0.3 → 2.0.4
- **Horas estimadas:** 0.1 hr

---

### 2026-12-04 (sesión 04-f) — 🐛 Caja Chica: segundo gasto sobreescribía al primero (colisión de folio)

#### 🐛 Bug — folioSecuencial usaba estado React que podía estar desactualizado
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Al guardar dos gastos seguidos, el segundo podía generar el mismo folio que el primero. Causa: `folioSecuencial` usaba `cajaGastos` del estado React, que podía ser `[]` si el auto-reload de 30s se disparaba entre los dos saves y Firestore aún no había confirmado el primer write (race condition). Fix: en `handleSaveGasto` se hace un `getCollectionDocs` fresco de Firestore antes de generar el folio, eliminando la dependencia del estado React. Verificado con 21 pruebas en emulador (8 escenarios: saves consecutivos, race condition, docs legacy, hueco en secuencia, otro mes, otra caja, tres seguidos, eliminar y recriar). Versión: 2.0.2 → 2.0.3
- **Horas estimadas:** 2.0 hr

---

### 2026-12-04 (sesión 04-e) — 🐛 Caja Chica: gastos eliminados reaparecían tras auto-reload

#### 🐛 Bug — docs legacy con ID de timestamp sobrevivían al borrar por folio
- **Archivos:** `lib/db.ts`, `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** `deleteDocument(folio)` solo borraba el doc cuyo ID era el folio. Los docs legacy (creados antes del fix, con ID = timestamp y campo `folio`) sobrevivían y reaparecían en el auto-reload de 30s. Se agregó `deleteDocumentsByField` en `lib/db.ts` que hace query por campo y batch-delete de TODOS los docs que coinciden. `handleEliminarGasto` ahora usa esta función. Verificado con 8 pruebas en emulador Firebase (incluye escenario legacy + folio-id duplicado). Versión: 2.0.1 → 2.0.2
- **Horas estimadas:** 1.5 hr

---

### 2026-12-04 (sesión 04-d) — ✨ Caja Chica: botón eliminar gasto (solo admin)

#### ✨ Mejora — admin puede eliminar gastos desde la tabla
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Nuevo botón 🗑 (Trash2) visible solo para admin en cada fila. Pide confirmación antes de borrar. Elimina el documento de Firestore via `deleteDocument` y actualiza el estado local. Si falla, restaura el gasto en estado. Permite limpiar gastos con folios incorrectos y volver a darlos de alta para que los folios arranquen desde 001. Versión: 2.0.0 → 2.0.1
- **Horas estimadas:** 0.2 hr

---

### 2026-12-04 (sesión 04-c) — ✨ Caja Chica: mostrar quién y por qué rechazó un gasto

#### ✨ Mejora — info de rechazo visible en la tabla
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** En la columna Estado de los gastos Rechazados ahora se muestra: motivo del rechazo (o "Sin motivo"), nombre de quien rechazó (`por [nombre]`) y fecha del rechazo. Versión: 1.9.9 → 2.0.0
- **Horas estimadas:** 0.1 hr

---

### 2026-12-04 (sesión 04-b) — ✨ Caja Chica: re-aprobar gastos rechazados

#### ✨ Mejora — botón ✓ disponible en gastos Rechazados
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Los botones de acción antes solo aparecían para estado "Revision". Ahora los gastos "Rechazados" muestran ✓ (re-aprobar) y ✏️ (editar). Los gastos "Aprobados" siguen sin botones. Versión: 1.9.8 → 1.9.9
- **Horas estimadas:** 0.1 hr

---

### 2026-12-04 (sesión 04-a) — ✨ Caja Chica: recarga automática de datos cada 30 s

#### ✨ Mejora — sincronización automática sin botón
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Extraída la lógica de carga en `loadData(soft?)`. El modo `soft=true` recarga silenciosamente sin spinner. `useEffect` lanza la carga inicial y luego un `setInterval` de 30 s que llama `loadData(true)` y se limpia al desmontar. Resuelve saldos desactualizados en uso multi-sesión sin requerir acción manual. Versión: 1.9.7 → 1.9.8
- **Horas estimadas:** 0.2 hr

---

### 2026-12-03 (sesión 03-f) — 🐛 Caja Chica: gastos nuevos sobrescriben existentes

#### 🐛 Bug — folio secuencial usaba conteo en lugar del máximo
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** `folioSecuencial()` generaba el siguiente número con `enMes.length + 1` (conteo de gastos en el mes). Tras la deduplicación, el conteo visible era menor al real (ej. 4 en lugar de 6), produciendo un folio ya existente (ej. ERI-2612-005). Al guardar con ese folio como docID, `upsertDocument` sobreescribía el gasto existente silenciosamente. Corregido a `Math.max(seq existentes) + 1`, que respeta huecos y no depende del conteo. Versión: 1.9.5 → 1.9.6
- **Horas estimadas:** 0.25 hr

---

### 2026-12-03 (sesión 03-e) — 🔧 Caja Chica: descripción truncada y filas muy altas

#### 🔧 Ajuste — descripción más ancha, botones de acción horizontales, filas más compactas
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Descripción: `max-w-[160px]` → `max-w-[260px]`. Botones Aprobar/Rechazar/Editar de vertical a horizontal con íconos compactos. Padding de filas `py-3` → `py-2.5`. Versión: 1.9.4 → 1.9.5
- **Horas estimadas:** 0.1 hr

---

### 2026-12-03 (sesión 03-d) — 🔧 Caja Chica: layout apretado en tabla de gastos

#### 🔧 Ajuste — gráfica donut compacta, tabla en ancho completo
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** La tabla de gastos (10 columnas) compartía el 66% del ancho con la gráfica donut. Se reorganizó: gráfica pasa a una franja horizontal compacta (donut + leyenda en grid) encima de la tabla, y la tabla ocupa el 100% del ancho disponible. Versión: 1.9.3 → 1.9.4
- **Horas estimadas:** 0.25 hr

---

### 2026-12-03 (sesión 03-c) — ✨ SAT: guardar contraseña de e.firma en la base de datos

#### ✨ Mejora — contraseña de e.firma se persiste en Firestore
- **Archivos:** `app/api/sat/configurar/route.ts`, `app/(dashboard)/configuracion/sat-descarga/page.tsx`
- **Descripción:** Al subir los archivos .cer y .key, la contraseña ahora se guarda en Firestore junto con certB64 y keyB64 (campo `password` en `configuracion/sat_efirma`). El route la devuelve en su respuesta para que el cliente la persista. Versión: 1.9.2 → 1.9.3
- **Horas estimadas:** 0.25 hr

---

### 2026-12-03 (sesión 03-b) — 🐛 SAT Descarga: "Error de red al solicitar" falso positivo

#### 🐛 Bug — rfc: undefined causaba excepción en Firestore
- **Archivos:** `app/api/sat/solicitar/route.ts`, `lib/sat-service.ts`, `app/(dashboard)/configuracion/sat-descarga/page.tsx`, `app/api/sat/verificar/route.ts`, `app/api/sat/descargar-paquete/route.ts`
- **Descripción:** El route de `/api/sat/solicitar` no incluía el RFC en su respuesta. El frontend guardaba `rfc: data.rfc` que era `undefined`. Firestore rechaza valores undefined y lanzaba error. El catch del frontend mostraba "Error de red al solicitar." en vez del error real. Fix: `buildSatService` ahora retorna `{ service, rfc }` usando `fiel.getRfc()`; el route incluye `rfc` en su respuesta; el frontend usa `?? null`; el catch ahora muestra el error real. Versión: 1.9.1 → 1.9.2
- **Horas estimadas:** 0.75 hr

---

### 2026-12-03 (sesión 03-a) — 🐛 Caja Chica: gastos duplicados en tabla

#### 🐛 Bug — documentos duplicados en Firestore por ID inconsistente
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Al crear un gasto se usaba `Date.now()` como ID del documento. Al aprobar/rechazar/editar se usaba el sufijo del folio (ej. `"001"`), creando un segundo documento en Firestore. Al recargar, ambos docs se cargaban y el gasto aparecía duplicado. Fix: usar el folio completo (`"ERI-2612-001"`) como ID en todas las operaciones. También se agregó deduplicación al cargar para limpiar los existentes. Versión: 1.9.0 → 1.9.1
- **Horas estimadas:** 0.5 hr

---

### 2026-12-02 (sesión 02-c) — 🐛 Caja Chica: foto de ticket ya no bloquea guardar gasto

#### 🐛 Bug — foto requerida impedía guardar gastos sin ticket físico
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** La validación `if (!foto) { setFotoErr(...); return; }` bloqueaba al usuario al intentar guardar un gasto cuando no había ticket físico que fotografiar. Se eliminó la validación para que la foto sea siempre opcional. Versión: 1.8.9 → 1.9.0
- **Horas estimadas:** 0.1 hr

---

### 2026-12-02 (sesión 02-b) — 🐛 Programación: Tiempo Descarga y Duración Total Colado no calculaban en turnos nocturnos

#### 🐛 Bug — calcTiempoDescarga retornaba vacío al cruzar medianoche
- **Archivo:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** La función `calcTiempoDescarga` usada para "Tiempo descarga (auto)" y "Duración total colado (auto)" devolvía `""` cuando `fin < inicio` en hora (p.ej. `23:32 → 00:15`). Se agregó `if (diff < 0) diff += 24 * 60` para manejar cruce de medianoche correctamente. Ahora `11:32 p.m. → 12:15 a.m.` = 43 min.
- **Horas estimadas:** 0.25 hr

---

### 2026-12-02 (sesión 02-a) — 🔧 Caja Chica: corregir display de Total Egresos y distribuciones

#### 🔧 Ajuste — Total Egresos muestra neto (bruto − devoluciones) y el historial solo activas
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** El KPI "Total Egresos" ahora muestra el neto (`Egresos directos + Distribuido - Devoluciones`) en lugar del bruto. Esto elimina la confusión de ver egresos > entradas cuando existen devoluciones que regresan dinero al principal. El panel de detalle ahora tiene tres columnas: ① Egresos directos, ② Distribuido bruto, ③ Devoluciones de cajas. El historial de distribuciones muestra solo las activas (no archivadas), con contador de archivadas visible.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-m) — ✨ Caja Chica: desglose de Entradas por planta en el KPI

#### ✨ Mejora — Desglose Allende / Pesquería en el panel de detalle de Entradas
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Al hacer clic en el KPI "Entradas de Efectivo" del Principal, el panel expandible ahora muestra el desglose por planta: Allende y Pesquería con su monto y conteo de recibos. Permite cuadrar el total de Caja Chica contra el módulo de Efectivo filtrando por planta.
- **Horas estimadas:** 0.25 hr

---

### 2026-12-01 (sesión 01-l) — 🐛 Caja Chica: Entradas de Efectivo incluía recibos de concreto cancelados

#### 🐛 Bug — totalEfectivoEntradas contaba recibos con remisión cancelada
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** El cálculo de Entradas de Efectivo en el principal de Caja Chica cargaba todos los registros de `efectivo` sin verificar si su remisión de origen estaba cancelada. Se aplicó el mismo fix del módulo Efectivo: cargar `remisiones` al inicio, construir `cancelledRemisionIds`, y filtrar en `recibosEntregadosValidos`. El conteo de recibos entregados en la UI también se actualizó para ser consistente.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-k) — 🐛 Caja Chica: saldo negativo tras reiniciar contadores

#### 🐛 Bug — Salidas no se archivaban al reiniciar contadores → saldo negativo
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** `handleReiniciarContadores` filtaba `salidasCaja` del estado local (podía estar incompleto o desactualizado), dejando `sals = []`. Resultado: las distribuciones se archivaban (Recibido = $0) pero las salidas no (Transferido seguía > $0), produciendo saldo negativo. Corrección: re-fetch directo de Firestore (`getCollectionDocs` para `cajasDistribuciones` y `cajasSalidas`) antes de archivar. Ahora la función también cubre registros que puedan estar fuera del estado local. Las cajas afectadas (ANGEL, ERIK, AZLY) se reparan haciendo clic en "Reiniciar contadores" de nuevo.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-j) — ✨ Efectivo: filtrar cancelados + editar importe admin; Recibos: sustituir folio cancelado

#### 🐛 Bug — #0126 y otros recibos cancelados aparecían activos en Control de Efectivo
- **Archivo:** `app/(dashboard)/efectivo/page.tsx`
- **Descripción:** Al cancelar un recibo en Recibos de Concreto, el registro espejo en la colección `efectivo` (origenConcreto) seguía mostrándose activo. Corregido cargando `cancelado` desde `remisiones` y construyendo `cancelledRemisionIds`. Los recibos de efectivo con `origenConcreto && reciboConcreteId` que estén en ese set se omiten del filtro.
- **Horas estimadas:** 0.5 hr

#### ✨ Mejora — Editar importe en Control de Efectivo (solo Administrador) con historial
- **Archivo:** `app/(dashboard)/efectivo/page.tsx`
- **Descripción:** Agrega ícono de lápiz junto al importe en la tabla de Recibos Concreto, visible solo para usuarios con `role === "admin"`. Al hacer clic abre modal con campo nuevo importe, motivo y vista del historial previo de modificaciones. El historial se guarda como array `historialImporte` en el documento de efectivo. Se muestra "N mod." debajo del importe cuando hay modificaciones.
- **Horas estimadas:** 1 hr

#### ✨ Mejora — Sustituir folio cancelado en Recibos de Concreto (solo Administrador)
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** En la lista de recibos, las filas CANCELADAS ahora muestran botón "Sustituir" (solo admin). Al hacer clic abre el formulario de nuevo recibo con el mismo folio/ID del cancelado. Al guardar, `persistReceipt` incluye `cancelado: false` para limpiar el flag en Firestore (merge), restaurando el folio como activo con los nuevos datos.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-i) — ✨ Caja Chica: archivar historial de distribuciones sin afectar saldos

#### ✨ Mejora — Botón "Archivar historial" en Historial de distribuciones
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Agrega campo `archivado?: boolean` a `DistribucionCaja`. Los registros archivados se ocultan del historial visual pero SIGUEN contando en los saldos de cada caja (ya que `totalRecibidoCaja` y `totalDistribuido` usan `distribuciones` completo sin filtrar archivados). El header del historial incluye botón "Archivar historial" (admin) que marca en batch todos los registros activos como `archivado:true`. Link "Ver archivados (n)" muestra los archivados con opción "Restaurar todo". Las filas archivadas no muestran el botón de editar.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-h) — 🐛 Caja Chica: 3 bugs corregidos

#### 🐛 Bug — Saldo incorrecto en tabla "Distribución por caja chica" (vista principal)
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** La tabla en vista Principal calculaba `saldo = recibido - gastado` sin descontar transferencias salientes (`transferencia_salida`) ni devoluciones (`devolucion_principal`). Causaba discrepancia visible entre el badge del tab (correcto) y la columna Saldo de la tabla. Corregido sumando `salidasCaja` al cálculo.
- **Horas estimadas:** 0.25 hr

#### 🐛 Bug — `aprobadoPor` / `rechazadoPor` hardcodeado como "Admin"
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Al aprobar o rechazar un gasto, los campos `aprobadoPor` / `rechazadoPor` siempre guardaban el string literal `"Admin"` en lugar del nombre real del usuario de sesión. Corregido usando `session?.name || session?.email || "Admin"`.
- **Horas estimadas:** 0.1 hr

#### 🐛 Bug — Pie de tabla de gastos sumaba gastos rechazados
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** El total en el `<tfoot>` de la tabla de gastos incluía los gastos rechazados, inflando el monto mostrado. Corregido excluyendo `estado === "Rechazado"` del conteo y la suma.
- **Horas estimadas:** 0.1 hr

---

### 2026-12-01 (sesión 01-g) — 🔧 Dev tools: recuperar folio #0126 desde navegador autenticado

#### 🔧 Ajuste — Herramienta de recuperación de folios en /dev
- **Archivos:** `app/(dashboard)/dev/page.tsx`
- **Descripción:** Se agregó la sección "Recuperar folios cancelados" en la pestaña Herramientas de `/dev`. Incluye el componente `RecuperarFolio126` que, con un clic, verifica si el folio ya existe y en caso contrario crea el documento placeholder `REC-126` en la colección `remisiones` con `cancelado: true`. La escritura ocurre desde el navegador autenticado como admin, resolviendo el error `permission-denied` que bloqueaba los scripts Node.js externos sin sesión Firebase.
- **Horas estimadas:** 0.25 hr

---

### 2026-12-01 (sesión 01-f) — ✨ Soft delete de recibos: cancelado con folio visible

#### ✨ Mejora — Recibos cancelados conservan folio en la lista
- **Archivos:** `lib/concreteReceipts.ts`, `app/(dashboard)/ventas/recibos-concreto/page.tsx`, `app/(dashboard)/configuracion/page.tsx`
- **Descripción:** En vez de eliminar físicamente el documento, se marca `cancelado: true` en Firestore. El folio sigue apareciendo en la tabla con badge rojo "Cancelado", texto atenuado y tachado (precio, m³), sin botones de acción. Los KPIs (total facturado, pendiente cobro, m³) usan solo `activeReceipts` (sin cancelados). `pendingReceipts` (abono a saldo) también excluye cancelados. La entrada en `programaciones` sí se borra para que no afecte cobros. El mismo comportamiento aplica cuando admin aprueba una solicitud `eliminar_recibo` desde Configuración.
- **Horas estimadas:** 0.75 hr

---

### 2026-12-01 (sesión 01-e) — ✨ Autorización requerida para editar/eliminar recibos de concreto

#### ✨ Mejora — Control de acceso en recibos de concreto
- **Archivos:** `lib/db.ts`, `app/(dashboard)/ventas/recibos-concreto/page.tsx`, `app/(dashboard)/configuracion/page.tsx`
- **Descripción:** Operadores ya no pueden editar ni eliminar recibos directamente. Al hacer clic en "Editar" o en el icono de papelera, se abre un modal que solicita el motivo y crea una `solicitudAutorizacion` (`tipo: editar_recibo` o `eliminar_recibo`). Se notifica a los autorizadores. En Configuración > Autorizaciones, el admin aprueba/rechaza: si aprueba `eliminar_recibo`, el recibo y su programación se borran automáticamente; si aprueba `editar_recibo`, el admin edita directamente. Admins y `canAuthorize=true` conservan acceso directo. Dos nuevos tipos agregados al union de `SolicitudAutorizacion`.
- **Horas estimadas:** 1.5 hr

---

### 2026-12-01 (sesión 01-d) — ✨ Precio M³ vacíos en programación de ventas

#### ✨ Mejora — Campo "Precio M³ vacíos" en drawer de Nuevo/Editar Pedido
- **Archivos:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** Se agregó `precioM3Vacios` al tipo `Programacion`, al tipo `VForm`, a `emptyForm()`, a `formFromProg()`, al objeto `newValues` (edición) y a `newProg` (nuevo). El campo aparece en el formulario justo debajo del grid M³ solicitados / M³ vacíos, solo cuando `m3Vacios > 0`. El `calcTotal()` ahora suma `m3Vacios × precioM3Vacios` al total. Reportes no requirió cambio: usa `r.total` que ya refleja el cargo. Al borrar los m³ vacíos, el campo precio se limpia automáticamente.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-c) — ✨ Saldo a favor aplicado en recibos de concreto

#### ✨ Mejora — Campo "Saldo a favor aplicado" en recibo de concreto
- **Archivos:** `lib/concreteReceipts.ts`, `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** Se agregó el campo `saldoFavor?: number` a `ConcreteReceipt`. El cálculo de `resta` ahora descuenta `anticipo + saldoFavor + abonos`. En el formulario aparece al lado de "Anticipo" (grid 2 cols). El panel de totales muestra columna "A favor" (en verde) solo cuando es > 0. El PDF impreso incluye línea "SALDO A FAVOR APLICADO" en verde cuando aplica. Al sincronizar con `programaciones` (cobros), `montoPagado` incluye `anticipo + saldoFavor`. El flujo anterior requería ajustar m³ con decimales para cuadrar el monto — ya no es necesario.
- **Horas estimadas:** 1 hr

---

### 2026-12-01 (sesión 01-b) — 🐛 Reportes mostraba entradas fantasma de recibos de concreto

#### 🐛 Bug — Entradas con 0 m³ y total no-nulo en "Detalle de pedidos"
- **Archivos:** `app/(dashboard)/reportes/page.tsx`
- **Descripción:** Reportes consultaba TODOS los documentos de `programaciones` en el rango de fechas, incluidos los creados por `ventas/recibos-concreto` con prefijo `recibo-*` y campo `origenRecibo: true`. Esos documentos tienen `total` pero no tienen `m3Totales` ni `precioM3`, lo que producía filas visibles con "0 m³", sin vendedor ni recibo, con montos reales (ej. Roberto Peña 30-nov: $39,600 / $25,117 / $6,500). Fix: agregar `origenRecibo?: boolean` al tipo local `Programacion` y filtrar `.filter((d) => !d.origenRecibo)` antes de `setProgramaciones`. Mismo patrón ya usado en `ventas/programacion`, `finanzas/cobros`, `transporte/programacion` y `crm/clientes`.
- **Horas estimadas:** 0.5 hr

---

### 2026-12-01 (sesión 01-a) — 🐛 Diagnóstico mejorado de e.firma vencida en SAT Configurar

#### 🐛 Bug — Mensaje de error genérico en validación de e.firma
- **Archivos:** `app/api/sat/configurar/route.ts`
- **Descripción:** El endpoint `/api/sat/configurar` retornaba "e.firma inválida o expirada" sin distinguir entre contraseña incorrecta y certificado vencido. Se mejoró el diagnóstico: si `Fiel.create` no lanza excepción pero `isValid()` = false, se importa `Credential` para inspeccionar el certificado. Ahora se muestra: (a) si es CSD en vez de FIEL, o (b) la fecha exacta de vencimiento con instrucción de renovación. Causa raíz detectada: certificado DCO101009QDA con fecha `202205` vencido en mayo 2026.
- **Horas estimadas:** 0.25 hr

---

## Noviembre 2026

### 2026-11-27 (sesión 27-e) — ✨ Selector Planta en Ventas + Operador AppSelect en Inventario

#### ✨ Mejora — Selector Allende/Pesquería en Ventas/Programación
- **Archivos:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** Se agregó selector de planta tipo chip (Allende / Pesquería) en el drawer "Nuevo Pedido" / "Editar Pedido", idéntico al de Programación Transporte. Se inicializa con `getCapturePlanta()` en `emptyForm` y con la planta del registro en `formFromProg`. El campo `planta` se incluye explícitamente en `newProg` y `newValues` al guardar, antes de llamar `withPlantaTag`.
- **Horas estimadas:** 0.5 hr

#### ✨ Mejora — Operador en Inventario cambiado a AppSelect con lista precargada
- **Archivos:** `app/(dashboard)/operaciones/inventario/page.tsx`
- **Descripción:** El campo Operador (opcional) en EntradaDrawer se cambió de `<input type="text">` a `<AppSelect>` con operadores activos precargados desde Firestore (`COLLECTIONS.operadores`, filtrado `baja == ""`). Se agregó `operadoresList` al `useState`, se carga en el `useEffect` existente junto con las demás colecciones, y se pasa como prop a `EntradaDrawer`.
- **Horas estimadas:** 0.25 hr

---

### 2026-11-27 (sesión 27-d) — ✨ Operador de Bomba en Programación + Operador en Inventario

#### ✨ Mejora — Operador de Bomba en FormDrawer de Transporte
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** Se agregó campo "Operador de Bomba" (AppSelect con lista de operadores de Firestore) en la sección Concreto del FormDrawer. El campo aparece condicionalmente solo cuando el T/D BOM normalizado es "Bomba". Se guarda como `operadorBomba` en Firestore y se rastrea en el historial de cambios. No se guarda si no hay valor seleccionado.
- **Horas estimadas:** 0.25 hr

#### ✨ Mejora — Nombre de Operador en Inventario de Materiales
- **Archivos:** `app/(dashboard)/operaciones/inventario/page.tsx`
- **Descripción:** Se agregó campo opcional "Operador" en el drawer de registro de movimientos de materiales (EntradaDrawer). El operador se guarda en el documento de Firestore si se llena. Se agregó columna "Operador" en la tabla de Movimientos. Verificación de Viajes (RemisionDespacho) ya mostraba el operador del chofer — sin cambios requeridos ahí.
- **Horas estimadas:** 0.25 hr

---

### 2026-11-27 (sesión 27-c) — 🐛 Planta defaulteaba a Allende en registros sin planta definida

#### 🐛 Bug — `formFromProg` usaba "Allende" hardcodeado como fallback de planta
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** En `formFromProg`, registros sin campo `planta` definido (creados antes del selector de planta) siempre cargaban el chip "Allende" aunque el usuario estuviera en sesión Pesquería. Al guardar, el registro se sellaba con planta=Allende y desaparecía de la vista de Pesquería. El usuario lo percibía como "no se guardó". **Fix:** El fallback ahora usa `getCapturePlanta()` que respeta la planta activa del usuario. Registros con planta explícita (Allende/Pesquería) siguen preservando su valor original.
- **Horas estimadas:** 0.25 hr

---

### 2026-11-27 (sesión 27-b) — ✨ Selector explícito de Planta en FormDrawer transporte

#### ✨ Mejora — Selector visual de Planta (SAP-style)
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** Se agregó un selector explícito de Planta en el FormDrawer de transporte (sección "Identificación del pedido"). Son dos botones tipo chip — Allende y Pesquería — con indicador circular de color marca. Por defecto carga la planta del registro en edición (`formFromProg`) o la planta activa de sesión en registros nuevos (`emptyForm`). El campo `planta` se agregó a `FormState`, `emptyForm` y `formFromProg`. `newProg` ahora usa `form.planta` explícitamente. Se agregó caso `PLANTA_REQUERIDA` en el catch con mensaje claro. Verificado con 7 casos en simulador: nuevos/edits/cambio manual/sesión Todas todos pasan.
- **Horas estimadas:** 0.5 hr

---

### 2026-11-27 (sesión 27-a) — 🐛 Programaciones de Pesquería se movían a Allende al editar

#### 🐛 Bug — `withPlantaTag` sobreescribía planta existente
- **Archivos:** `lib/auth.ts`, `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** `withPlantaTag()` siempre sellaba el campo `planta` con la planta activa de la sesión del usuario, sin importar si el documento ya tenía una planta concreta asignada. Al editar una programación de Pesquería desde una sesión de Allende, el campo `planta` se sobreescribía a "Allende". El mismo bug afectaba la auto-migración de totales (line 2567), el update de SGP (2695), el update de cxcId (2898) y los edits de ventas/programacion (1373). **Fix 1:** `withPlantaTag` ahora preserva `data.planta` si ya tiene un valor concreto distinto de "Todas". **Fix 2:** `newProg` en el FormDrawer de transporte ahora incluye `planta: initial?.planta` para que `withPlantaTag` lo vea al editar. Verificado con 6 casos en simulador de Node.js: nuevos registros se sellan correctamente, edits preservan la planta original, legacy con "Todas" se sella.
- **Horas estimadas:** 0.5 hr

---

### 2026-11-25 (sesión 25-i) — ✨ Programación: cambio de planta con flujo de autorización

#### ✨ Mejora — Solicitud de cambio de planta (SAP-style)
- **Archivos:** `lib/db.ts`, `app/(dashboard)/transporte/programacion/page.tsx`, `app/(dashboard)/configuracion/page.tsx`
- **Descripción:** Se implementó el flujo completo de cambio de planta para programaciones. El botón "Cambiar planta" aparece junto a "Eliminar" para administradores. Al hacer clic abre un modal SAP-style que muestra: planta origen (readonly), selector de planta destino (solo muestra opciones diferentes a la actual), y campo de motivo obligatorio. Al enviar, crea una solicitud en `solicitudesAutorizacion` con `tipo: "cambio_planta_programacion"`, `plantaOrigen`, `plantaDestino` y notifica a autorizadores. En Configuración → Autorizaciones, el supervisor ve el movimiento (Allende → Pesquería) con la flecha visual, puede aprobar (actualiza `planta` en Firestore) o rechazar. Se extendió `SolicitudAutorizacion` en `lib/db.ts` con los campos `plantaOrigen` y `plantaDestino`.
- **Horas estimadas:** 1.0 hr

---

### 2026-11-25 (sesión 25-h) — 🐛 Dashboard: filtro de canceladas nunca coincidía (typo masculino/femenino)

#### 🐛 Bug — estadoSAT es "Cancelado" (masculino), el filtro buscaba "Cancelada" (femenino)
- **Archivo:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** El tipo real de `estadoSAT` en Firestore es `"Vigente" | "Cancelado" | "Sustituida"` (masculino, confirmado en línea 43 de SatAccountsPage.tsx). Los dos intentos anteriores fallaron porque filtraban `!== "Cancelada"` y `sat !== "cancelada"` — valores que nunca coinciden con `"Cancelado"`. Solución definitiva: el filtro solo acepta registros donde `estadoSAT === "Vigente"` (whitelist, no blacklist), lo que automáticamente excluye "Cancelado" y "Sustituida". Se aplicó en los 4 lugares: `cxcVigentes`, alerta cartera vencida, widget CxC por vencer y contador del pie. Se agregó `cxcCanceladas` y `totalCancelado` como memos para el desglose del subtitle: "Bruto $X · Canceladas: −$Y (N) · Z vigentes".
- **Horas estimadas:** 0.4 hrs

---

### 2026-11-25 (sesión 25-g) — 🐛 Dashboard: KPI "Por cobrar" seguía incluyendo facturas canceladas

#### 🐛 Bug — Filtro de canceladas incompleto en dashboard
- **Archivo:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** El fix anterior solo excluía registros con `estadoSAT === "Cancelada"`, pero las facturas canceladas en Firestore usan `status === "Cancelado"` (no el campo `estadoSAT`). Se amplió el filtro de `cxcVigentes` para excluir cualquier registro donde `status` sea "pagado", "cancelado" o "cancelada" (comparación case-insensitive) O donde `estadoSAT === "cancelada"`. Se aplicó el mismo filtro consistente en: KPI subtitle, alerta de cartera vencida, widget CxC por vencer, y contador del pie. También se protegió `c.total ?? 0` para evitar NaN en registros incompletos.
- **Horas estimadas:** 0.3 hrs

---

### 2026-11-25 (sesión 25-f) — 🐛 Estado de cuenta: error "unsupported color function lab" al generar PDF

#### 🐛 Bug — html2canvas no podía parsear colores oklch/lab de Tailwind v4
- **Archivo:** `app/(dashboard)/finanzas/estado-cuenta-clientes/page.tsx`
- **Descripción:** Tailwind v4 define sus colores usando `oklch()`, `lab()` y `color(display-p3)` en CSS custom properties a nivel `:root`. html2canvas no soporta estas funciones de color modernas y lanzaba el error "Attempting to parse an unsupported color function 'lab'". Se agregó el callback `onclone` a html2canvas que recorre todas las hojas de estilo del clon y elimina las reglas que contienen estas funciones antes de que el motor de renderizado las intente parsear. El template PDF usa únicamente estilos inline con colores hex, por lo que eliminar esas reglas no tiene efecto visual.
- **Horas estimadas:** 0.3 hrs

---

### 2026-11-25 (sesión 25-e) — ✨ CXC: combobox de programación mejorado con más datos

#### ✨ Mejora — Combobox de programación muestra total, saldo pendiente y obra
- **Archivo:** `components/finanzas/SatAccountsPage.tsx`
- **Descripción:** Se mejoró el combobox de selección de programación en el modal "Editar cuenta por cobrar". Ahora cada item muestra: folio (en rojo si seleccionado), cliente, obra (`nombreObra`) si existe, total formateado, saldo restante cuando hay pagos parciales, y badge "Saldado/Pendiente". El filtro de búsqueda se amplió para incluir `nombreObra` y monto. El placeholder actualizado indica "folio, cliente, obra o monto". Altura de la lista aumentada a `max-h-64`.
- **Horas estimadas:** 0.3 hrs

---

### 2026-11-25 (sesión 25-d) — 🐛 CXC: drawer no cubría el fondo completo (blur incompleto)

#### 🐛 Bug — Overlay del drawer no cubría toda la pantalla
- **Archivo:** `components/finanzas/SatAccountsPage.tsx`
- **Descripción:** Los drawers de CXC/CXP (FormDrawer, AbonoDrawer, EditAbonoDrawer) usaban `fixed inset-0 z-50` pero al estar dentro del scroll container de `<main class="overflow-y-auto">`, Chrome los confinaba al painted area del contenedor y dejaba visible la fila inferior de la tabla sin blur. Se migró a `createPortal(jsx, document.body)` en los tres drawers para escapar cualquier stacking context y garantizar cobertura total del viewport.
- **Horas estimadas:** 0.3 hrs

---

### 2026-11-25 (sesión 25-c) — 🐛 Dashboard: KPI "Por cobrar" incluía facturas canceladas

#### 🐛 Bug — Monto incorrecto en KPI "Por cobrar" del dashboard
- **Archivo:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** El filtro de `porCobrar` solo excluía `status !== "Pagado"` pero no excluía `estadoSAT === "Cancelada"`, por lo que las facturas canceladas sumaban al total y daban un monto incorrecto. Se agregó `cxcVigentes` como memo separado (excluye Pagadas y Canceladas) y se usa para calcular `porCobrar`. El subtitle del KPI ahora muestra "X vigentes · Y canceladas excluidas" cuando hay canceladas.
- **Horas estimadas:** 0.2 hrs

---

### 2026-11-25 (sesión 25-b) — ✨ Estado de cuenta: generación de PDF profesional (SAP-style)

#### ✨ Mejora — Botón "Generar estado" ahora genera PDF real
- **Archivo:** `app/(dashboard)/finanzas/estado-cuenta-clientes/page.tsx`
- **Descripción:** El botón "Generar estado" antes solo actualizaba un timestamp (no generaba nada). Se implementó generación completa de PDF SAP-style con html2canvas + jsPDF. El PDF incluye: (1) header oscuro con nombre de empresa y título "ESTADO DE CUENTA" con período; (2) bloque de datos del cliente (RFC, días crédito, límite, m³); (3) 4 KPIs de resumen (saldo inicial, cargos, abonos, saldo final) + badges de vencido/por vencer; (4) tabla de movimientos con filas alternadas, referencia en rojo, tipo badge, cargo/abono/saldo coloreados y fila de totales; (5) footer con instrucciones de pago y línea de autorización. Soporte multi-página. Archivo nombrado `estado-cuenta-{cliente}-{inicio}-{fin}.pdf`. Se cargan datos de empresa desde `configuracion/empresa-remisiones`.
- **Horas estimadas:** 1.5 hrs

---

### 2026-11-25 (sesión 25-a) — ✨ CXC: buscador en selector de programación vinculada

#### ✨ Mejora — Combobox con filtro en modal "Editar cuenta por cobrar"
- **Archivo:** `components/finanzas/SatAccountsPage.tsx`
- **Descripción:** El `<select>` nativo fue reemplazado por un combobox div-based profesional. Muestra el valor seleccionado como trigger, al hacer clic abre un panel inline (sin position:absolute — el modal tiene overflow-hidden que clippearía un dropdown flotante). El panel tiene búsqueda por folio o cliente, lista ordenada por folio desc (más recientes primero), opción "Sin vincular", ítems con folio monoespaciado + cliente + fecha. Click-outside cierra el panel. El filtro y estado se limpian al abrir/cerrar el modal.
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-23 (sesión 23-a) — ✨ Diesel: horómetro en carga de combustible

#### ✨ Mejora — Lectura de horómetro por carga (patrón SAP PM)
- **Archivo:** `app/(dashboard)/transporte/diesel/page.tsx`
- **Descripción:** Se agregaron campos de horómetro al registro de carga de combustible siguiendo el patrón de SAP Plant Maintenance. Al seleccionar una unidad el sistema auto-puebla "Lectura anterior" con el último horómetro registrado para esa unidad. El usuario captura la lectura nueva y el sistema calcula automáticamente horas transcurridas (readonly) y consumo en L/h (readonly). Validación secuencial: la lectura nueva debe ser mayor a la anterior (campo invalida si no). Alertas de consumo anormal: >20 L/h (elevado) y <0.5 L/h (inusualmente bajo). La fila expandida muestra tarjeta de horómetro con rango anterior→nuevo y L/h. El XLSX incluye 4 columnas nuevas: Horómetro Ant., Horómetro Nuevo, Horas Transcurridas, Consumo L/h.
- **Horas estimadas:** 1.2 hrs

---

### 2026-11-20 (sesión 20-b) — 🐛 Cobros: spinner infinito en cuentas con primer login reciente

#### 🐛 Bug — Cobros (y cualquier módulo) se quedaba cargando indefinidamente en primer login
- **Archivos:** `lib/firebase.ts`, `lib/db.ts`, `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Dos bugs independientes que producían el mismo síntoma. Bug A (login directo con token frío): race condition de Firebase Auth — `subscribeToCollection` y `getCollectionDocs` arrancaban antes de que `onAuthStateChanged` confirmara la sesión; Firestore veía `request.auth = null` y rechazaba. Solución: exportar `authReady` desde `lib/firebase.ts` (promesa que resuelve en el primer disparo de `onAuthStateChanged`); ambas funciones ahora la esperan. Bug B (impersonación): la línea `checkDone()` vivía DESPUÉS del `setPagos(...sort(...))` — si algún pago tenía `fecha: null`, el sort lanzaba un error silenciado y `loadedPagos` quedaba en false para siempre; con la cuenta de Allende afectaba documentos distintos a los de Pesquería. Solución: mover todos los `checkDone()` ANTES de la línea que procesa datos, y usar `?? ""` en todos los sorts para que un campo null no tire.
- **Horas estimadas:** 0.8 hrs

---

### 2026-11-20 (sesión 20-a) — 🐛 Programación ventas: folios duplicados y planta incorrecta

#### 🐛 Bug — `getCapturePlanta()` usaba planta de perfil en vez de selección activa del header
- **Archivo:** `lib/auth.ts`
- **Descripción:** `getCapturePlanta()` revisaba primero `session.planta` (planta del perfil del usuario) antes de `session.plantaActiva` (selección del header). Esto hacía que todos los documentos se guardaran con la planta del perfil aunque el usuario hubiera cambiado la planta activa en el selector del header. Se simplificó la función para usar directamente `getActivePlanta()`, que ya tiene la prioridad correcta: `plantaActiva ?? planta ?? "Todas"`.
- **Horas estimadas:** 0.3 hrs

#### 🐛 Bug — Folios duplicados en programaciones de ventas (race condition)
- **Archivos:** `lib/db.ts`, `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** `generarFolio(allProgs)` usaba el snapshot local de React (limitado a 400 docs y potencialmente desactualizado) para calcular el siguiente número de folio. Con dos usuarios guardando simultáneamente, ambos veían el mismo máximo y generaban el mismo folio. Se reemplazó por `nextFolioProgramacion()` en `lib/db.ts`: usa una transacción Firestore atómica sobre el documento `counters/programaciones-{año}` que incrementa y devuelve el siguiente número sin condición de carrera. En el primer uso (cuando el contador no existe), la función consulta el folio máximo existente en Firestore para inicializar el contador desde ahí y no reiniciar desde 1.
- **Horas estimadas:** 0.8 hrs

---

### 2026-11-19 (sesión 19-q) — ✨ Dev Tools: tester de notificaciones

#### ✨ Mejora — Enviar notificaciones de prueba desde Dev Tools
- **Archivo:** `app/(dashboard)/dev/page.tsx`
- **Descripción:** Se agregó una nueva tarjeta "Tester de notificaciones" en la pestaña Herramientas de `/dev`. Permite seleccionar destinatario (todos o un usuario específico por email), tipo de notificación, título y detalle. Al disparar, escribe documentos reales en la colección `notificaciones` de Firestore que el header del destinatario recibe en tiempo real vía la campana. Útil para verificar que el sistema de notificaciones de autorizaciones funciona correctamente.
- **Horas estimadas:** 0.3 hrs

---

### 2026-11-19 (sesión 19-p) — ✨ Caja Chica: control de acceso por rol

#### ✨ Mejora — Operadores solo ven y operan su propia caja
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Se implementó restricción completa por rol. Operadores: solo ven cajas asignadas a su email (se eliminó el filtro que mostraba cajas sin responsable), arrancan directo en su caja (no en Principal), no ven tab Principal, no ven botones Nueva caja / Distribuir / Devolver / Transferir / Settings. Solo pueden registrar gastos y exportar CSV. Admins: comportamiento sin cambios, ven todo.
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-19 (sesión 19-o) — 🐛 Caja Chica: modal Transferir tenía el mismo bug que Devolver

#### 🐛 Bug — Modal "Transferir" no procesaba los valores del formulario
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Mismo bug que Devolver: `FormModal` guarda valores con la clave `"Caja destino *"` / `"Monto *"` (textContent incluye el span *), pero el handler leía `values["Caja destino"]` y `values.Monto` → undefined → monto=0 → salía sin hacer nada. Se reemplazó por modal controlado con estado React propio, preview en tiempo real (quedaría X, destino recibirá Y), select nativo para caja destino, validaciones antes del write, Firestore write antes del setState, try/catch.
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-19 (sesión 19-n) — 🐛 Caja Chica: tab mostraba total recibido en vez de saldo real

#### 🐛 Bug — Chip del tab mostraba monto recibido, no saldo disponible
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** El chip de cada caja calculaba `rec - gas` (distribuciones menos gastos aprobados) pero no restaba `salidasCaja` (devoluciones ni transferencias). La fórmula correcta es `rec - gas - outs`, igual que `saldoCaja`.
- **Horas estimadas:** 0.1 hrs

---

### 2026-11-19 (sesión 19-m) — 🐛 Caja Chica: devolución a caja principal no funcionaba

#### 🐛 Bug — Modal "Devolver fondos" no procesaba el monto
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** El modal usaba `FormModal` con inputs sin `name` attr. `FormModal` lee valores por texto de `<label>`, así que la clave era `"Monto a devolver *"` pero `handleDevolver` leía `values.Monto` (undefined → 0 → retornaba sin hacer nada). Se reemplazó por modal controlado con estado React propio. Ahora muestra preview en tiempo real (saldo actual / a devolver / quedaría), valida antes de guardar, y el Firestore write ocurre antes de actualizar el state.
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-19 (sesión 19-l) — ✨ Notificaciones en solicitudes de autorización

#### ✨ Mejora — Todas las solicitudes de autorización notifican a los autorizadores
- **Archivos:** `lib/notificaciones.ts` (nuevo), `crm/clientes`, `finanzas/cobros`, `operaciones/inventario`, `ventas/programacion`, `transporte/programacion`
- **Descripción:** Se creó la función helper `notificarAutorizadores()` centralizada. Ahora cuando cualquier usuario genera una solicitud (nuevo cliente, editar pago, editar inventario, eliminar programación), todos los usuarios con `canAuthorize: true` reciben automáticamente una notificación en el bell del Header con link directo a Configuración > Autorizaciones. Transporte ya tenía la lógica inline; se migró al helper centralizado.
- **Horas estimadas:** 1 hr

---

### 2026-11-19 (sesión 19-k) — 🐛 Auditoría: manejo de errores en handlers críticos

#### 🐛 Bug — Cobros: `handleEliminar` sin catch ni toast de éxito
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** El handler usaba `try/finally` pero sin `catch`, por lo que un error en Firestore se propagaba silenciosamente sin notificar al usuario. Se agregó bloque `catch` con toast de error y toast de éxito al completar.
- **Horas estimadas:** 0.2 hrs

#### 🐛 Bug — Cobros: `handleAprobarpagosol` sin try/catch
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Handler de aprobación de solicitudes de pago sin manejo de errores. Se envolvió en try/catch con toast de error.
- **Horas estimadas:** 0.1 hrs

#### 🐛 Bug — Cobros: `handleMergeClientes` sin try/catch ni toast
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Unificación de clientes sin manejo de errores ni confirmación visual de éxito. Se agregó try/catch y toasts de éxito/error.
- **Horas estimadas:** 0.1 hrs

#### 🐛 Bug — Transporte Programación: `handleDeleteConfirmado` actualizaba estado antes del write
- **Archivo:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** El state se eliminaba antes de completar el `deleteDocument`. Si el write fallaba, la programación desaparecía de la UI sin ser eliminada en Firestore. Se corrigió el orden y se agregó try/catch.
- **Horas estimadas:** 0.2 hrs

#### 🐛 Bug — CRM Clientes: `handleDelete` sin try/catch, sin toast, estado antes del write
- **Archivo:** `app/(dashboard)/crm/clientes/page.tsx`
- **Descripción:** Eliminación de cliente sin manejo de errores, sin feedback al usuario y con state actualizado optimistamente antes del write. Se corrigió el orden y se agregó try/catch con toasts.
- **Horas estimadas:** 0.2 hrs

#### 🐛 Bug — Ventas Programación: `syncClienteM3` sin try/catch
- **Archivo:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** La sincronización de m³ acumulados del cliente se llamaba como fire-and-forget sin manejar errores. Se agregó try/catch para no romper silenciosamente la actualización.
- **Horas estimadas:** 0.1 hrs

---

### 2026-11-19 (sesión 19-j) — 🐛 Configuración: aprobar editar_pago ahora aplica el cambio

#### 🐛 Bug — Configuración > Autorizaciones: aprobación de pagos no aplicaba el cambio
- **Archivo:** `app/(dashboard)/configuracion/page.tsx`
- **Descripción:** Las solicitudes de tipo `editar_pago` aparecían en Configuración con el label "Edición de inventario" y al aprobarlas desde ahí solo se marcaban como "aprobada" sin modificar el pago en Firestore. Se agregó el caso `editar_pago` al handler de aprobación, se corrigió el label a "Edición de pago" y se añade el desglose de campos cambiados (fecha, monto, tipo).
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-19 (sesión 19-i) — ✨ Programación: buscador en vista tabla + folio visible

#### ✨ Mejora — Programación: buscador por folio/cliente/vendedor en vista tabla
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`, `ExcelView.tsx`
- **Descripción:** Se agregó un campo de búsqueda en las vistas Día/Semana/Mes/Rango (igual al de Rastreo de viajes). Filtra por folio de programación, cliente, vendedor o dirección. También se muestra el folio (ej. PROG-2026-0518) debajo de la fecha en la columna DÍA de la tabla.
- **Horas estimadas:** 0.5 hrs

---

### 2026-11-19 (sesión 19-h) — 🐛 Cobros: orden correcto de coladas y remisiones

#### 🐛 Bug — Cobros: remisiones del cliente ordenadas por fecha correcta
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Las remisiones en el estado de cuenta de un cliente se ordenaban con `localeCompare` sobre fechas en formato `DD/MM/YYYY`, lo que producía orden lexicográfico incorrecto (ej. marzo aparecía antes que septiembre). Se reemplazó por comparación de timestamps parseando el formato DD/MM/YYYY.
- **Horas estimadas:** 0.25 hrs

#### 🔧 Ajuste — Cobros: coladas pendientes ordenadas más recientes primero
- **Archivo:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** En el formulario Nuevo Pago y el detalle de pago, las coladas pendientes se mostraban en orden ascendente (más antiguas primero). Ahora se muestran descendentes (más recientes primero) para facilitar la lectura. La lógica de auto-aplicación (FIFO) sigue aplicando de más antigua a más reciente internamente.
- **Horas estimadas:** 0.25 hrs

---

### 2026-11-19 (sesión 19-g) — ✨🐛 Cobros: reconciliación de abonos + solicitudes globales

#### ✨ Mejora — Herramienta de reconciliación de abonos (superadmin)
- **Archivos:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Función `handleReconciliarAbonos` que recalcula `montoPagado` de cada programación sumando los abonos reales de todos los pagos. Detecta discrepancias (ej. residuales de $0.59 de distribuciones antiguas) y las corrige en Firestore. Botón "Reconciliar datos" visible en el landing del módulo solo para superadmin. Permite corregir todos los clientes en un solo clic.
- **Horas estimadas:** 0.5 h

#### ✨ Mejora — Solicitudes de edición de pagos en landing global
- **Archivos:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Panel en el landing del módulo (sin cliente seleccionado) que muestra todas las solicitudes de edición pendientes con aprobar/rechazar, sin necesidad de navegar al tab Pagos de cada cliente. Se complementa con la carga inicial desde Firestore (fix anterior).
- **Horas estimadas:** 0.25 h

---

### 2026-11-19 (sesión 19-f) — 🐛🐛 Cobros: auto-asociar abonos + cargar solicitudes pendientes

#### 🐛 Bug — Coladas seleccionadas al crear pago se ignoraban
- **Archivos:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Al crear un pago, el usuario seleccionaba coladas pendientes y el sistema las descartaba (guardaba `abonos: []`). Ahora `handleSave` auto-distribuye el monto entre las programaciones seleccionadas en orden (más antigua a más reciente), actualiza `montoPagado` en cada una y guarda los abonos correctamente. Se propagó `progUpdates` al padre para actualizar `progs` sin esperar la suscripción.
- **Horas estimadas:** 0.5 h

#### 🐛 Bug — Pagos anteriores sin asociar: banner de recuperación
- **Archivos:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Pagos registrados antes del fix (con `abonos: []`) muestran un banner amarillo "Pago sin asociar a coladas" con botón "Aplicar automáticamente". Al hacer clic, `handleAutoAplicar` distribuye el saldo del pago en las coladas pendientes del cliente (mismo algoritmo que la creación) y persiste en Firestore.
- **Horas estimadas:** 0.25 h

#### 🐛 Bug — Solicitudes de edición de pagos no se cargaban al entrar al módulo
- **Archivos:** `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** `solicitudesPagos` arrancaba vacío y solo se llenaba con solicitudes creadas en la misma sesión. El superadmin no veía solicitudes pendientes de sesiones anteriores. Se agregó `getCollectionDocs` con filtro `tipo === "editar_pago"` en el `useEffect` inicial, filtrando `status === "pendiente"` en cliente.
- **Horas estimadas:** 0.25 h

---

### 2026-11-19 (sesión 19-e) — 🐛 Caja Principal: corregir fórmula totalDistribuido

#### 🐛 Bug — Saldo de Caja Principal inflado por transferencias entre cajas
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** La fórmula `totalDistribuido` sumaba TODOS los docs en `cajasDistribuciones`, incluyendo entradas de tipo `transferencia_entrada` (movimientos inter-caja). Esto inflaba incorrectamente el total distribuido del principal en el monto de cada transferencia entre cajas, mostrando un saldo de Principal más negativo de lo real. Fix: filtrar `tipo !== "transferencia_entrada"` antes de sumar.
- **Horas estimadas:** 0.25 h

---

### 2026-11-18 (sesión 19-d) — ✨ Cajas Chicas: transferencias, devoluciones, inactivas y edición

#### ✨ Mejora — Transferencia entre cajas chicas
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`, `lib/db.ts`
- **Descripción:** Desde cualquier caja chica (botón "Transferir" en el header) se puede enviar fondos a otra caja con monto, caja destino, concepto, fecha y autorización. Crea una SalidaCaja en la caja origen y una DistribucionCaja de tipo "transferencia_entrada" en la caja destino. Ambas cajas reflejan el movimiento en su saldo y bitácora.
- **Horas estimadas:** 0.5 h

#### ✨ Mejora — Devolución de caja chica a caja principal
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Botón "Devolver" en el header de cada caja chica. Registra una SalidaCaja de tipo "devolucion_principal" que reduce el saldo de la caja y suma de vuelta al saldo de Caja Principal. El KPI de saldo en Caja Principal ahora muestra la línea de devoluciones.
- **Horas estimadas:** 0.25 h

#### ✨ Mejora — Ver y reactivar cajas desactivadas
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Tab "Inactivas (N)" en las pestañas de cajas. Al expandir muestra todas las cajas desactivadas con su saldo histórico, planta y responsable. Botón "Reactivar" las devuelve a la vista activa.
- **Horas estimadas:** 0.25 h

#### ✨ Mejora — Editar movimientos (gastos y distribuciones)
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Botón "Editar" en gastos con estado Revisión (edita fecha, monto, descripción, categoría, no. ticket y autoriza). Botón lápiz en cada fila de la tabla de distribuciones/historial (edita fecha, monto, concepto y autoriza). Cambios persisten en Firestore.
- **Horas estimadas:** 0.5 h

---

### 2026-11-18 (sesión 19-c) — 🐛 Fix SAT Descarga Masiva no funcionaba

#### 🐛 Fix — Descarga SAT nunca enviaba credenciales a las APIs
- **Archivos:** `app/(dashboard)/configuracion/sat-descarga/page.tsx`, `app/(dashboard)/facturacion/page.tsx`, `app/api/sat/solicitar/route.ts`
- **Descripción:** Tres bugs críticos: (1) La página `/configuracion/sat-descarga` cargaba config desde `/api/sat/config-status` que ya solo devuelve `{ok:true}` — nunca obtenía `certB64`/`keyB64`. (2) `handleSolicitar`, `verificar` y `descargarPaquete` no pasaban `certB64`/`keyB64` a las APIs del SAT que los requerían. (3) `DescargaSATTab` en facturación nunca se renderizaba — la tab "Descarga CFDI" solo mostraba la consulta de Facturama. Bonus: validación de `direccion` y `tipo` en `solicitar`. Verificado con 53 tests automatizados (HTTP + lógica).
- **Horas estimadas:** 1 h

---

### 2026-11-18 (sesión 19-b) — ✨ Auto-marcar entregado al capturar remisión

#### ✨ Mejora — Programación se marca "Entregado" automáticamente al guardar con remisión
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** Al guardar una programación desde el drawer "Completar programación", si algún chofer tiene número de remisión capturado y la programación aún no está en fase "Entregado", el sistema la marca automáticamente como entregada y registra entrada en historial. Elimina la necesidad de hacer el paso manual "Marcar como entregado" cuando ya se capturó la remisión de entrega.
- **Horas estimadas:** 0.25 h

---

### 2026-11-18 (sesión 19) — ✨ Calizas CXP en Inventario

#### ✨ Nueva tab "Calizas CXP" en módulo Inventario
- **Archivos:** `lib/db.ts`, `app/(dashboard)/operaciones/inventario/page.tsx`
- **Descripción:** Nuevo módulo de cuentas por pagar a proveedor de calizas. Incluye: (1) campo `precioUnitario` y `costoTotal` en EntradaMaterial — aparece automáticamente al registrar material que contiene "caliz" en almacén; (2) tab "Calizas CXP" con 4 KPIs (toneladas período, costo período, total pagado, saldo pendiente); (3) tabla de entregas filtrada por período; (4) tabla histórica de pagos; (5) drawer "Registrar pago" (fecha, monto, referencia, nota); (6) export a Excel con dos hojas (Entradas + Pagos); (7) nueva colección Firestore `pagosProveedorMat`. Permite cuadrar contra estados de cuenta del proveedor.
- **Horas estimadas:** 2.5 h

---

### 2026-11-17 (sesión 18-b) — Fix: KPI "Total cobrado" en efectivo

#### 🐛 Fix — Total importe efectivo sumaba monto completo del recibo en lugar de lo cobrado
- **Archivos:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`, `app/(dashboard)/efectivo/page.tsx`
- **Descripción:** El sync de recibos-concreto a efectivo guardaba `importe: realTotal` (monto total facturado), pero el KPI sumaba ese total sin considerar que solo el `anticipo` había sido cobrado. Fix: el sync ahora también guarda `montoCobrado: nextReceipt.anticipo ?? 0`. El KPI usa `montoCobrado` para registros de origen concreto y `importe` para registros manuales. KPI renombrado de "Total importe" a "Total cobrado" para mayor claridad.
- **Horas estimadas:** 0.5 h

---

### 2026-11-17 (sesión 18) — Horómetro al estilo TMS profesional

#### ✨ Mejora — Horómetro: validación, referencia histórica y delta automático (SAP/TMS style)
- **Archivos:** `app/(dashboard)/transporte/mantenimiento/page.tsx`
- **Descripción:** El campo Horómetro ahora se comporta como un contador de medición profesional: (1) muestra el último valor registrado para esa unidad como referencia ("Último: 17,876.8 h · 01/10/2026"), (2) calcula y muestra el delta automáticamente ("Δ +245.3 h") cuando el valor es válido, (3) muestra aviso rojo si el valor capturado es menor al último registro, (4) bloquea el guardado si se intenta capturar un horómetro inferior al máximo histórico de esa unidad. `allEventos` se pasa al drawer como prop; `lastHorometroInfo` se calcula con `useMemo` tomando el máximo horómetro registrado para la unidad (excluyendo el registro en edición).
- **Horas estimadas:** 0.5 h

---

### 2026-11-17 (sesión 17) — Audit logs globales + modal confirmación + selector de planta unificado

#### ✨ Mejora — Audit log automático en todas las eliminaciones
- **Archivos:** `lib/db.ts`, `lib/errorLogger.ts`
- **Descripción:** `deleteDocument` ahora guarda automáticamente el documento antes de eliminarlo y registra en `auditLog` (Firestore) con acción, colección, documentId, usuario, planta, timestamp y snapshot `before`. Sin cambios en cada módulo.
- **Horas estimadas:** 1 h

#### ✨ Mejora — Modal de confirmación global para borrar (DeleteProvider)
- **Archivos:** `lib/delete-context.tsx` (nuevo), `app/(dashboard)/layout.tsx`, `app/(dashboard)/transporte/diesel/page.tsx`, `app/(dashboard)/transporte/operadores/page.tsx`, `app/(dashboard)/ventas/productos/page.tsx`, `app/(dashboard)/ventas/obras/page.tsx`, `app/(dashboard)/finanzas/cobros/page.tsx`, `app/(dashboard)/transporte/programacion/page.tsx`
- **Descripción:** Contexto React global `DeleteProvider` con hook `useConfirmDelete`. Todos los módulos ahora piden autorización antes de borrar con un modal dark-theme con botón rojo "Eliminar". Reemplaza los modales inline ad-hoc en cada página.
- **Horas estimadas:** 1.5 h

#### ✨ Mejora — Componente PlantaFilter unificado en todos los módulos
- **Archivos:** `components/PlantaFilter.tsx` (nuevo), `lib/useCollection.ts`, `app/(dashboard)/ventas/recibos-concreto/page.tsx`, `app/(dashboard)/ventas/remisiones/page.tsx`, `app/(dashboard)/transporte/diesel/page.tsx`, `app/(dashboard)/reportes/page.tsx`, `app/(dashboard)/transporte/programacion/page.tsx`, `app/(dashboard)/transporte/mantenimiento/page.tsx`, `app/(dashboard)/operaciones/inventario/page.tsx`, `app/(dashboard)/efectivo/page.tsx`, `app/(dashboard)/finanzas/cobros/page.tsx`
- **Descripción:** Un solo componente de selector Todas/Allende/Pesquería con diseño dark consistente (rojo/azul/verde). Modo controlado (filtro local, sin tocar sesión) y modo uncontrolled (actualiza sesión global). `useCollectionWithLoading` y `useCollection` escuchan `duro:session-updated` para re-filtrar en tiempo real sin recargar. Inventario reemplazó su selector custom; recibos-concreto agrega badge de planta por fila cuando está en "Todas".
- **Horas estimadas:** 2 h

#### 🐛 Fix — Recibo #0086 "desaparecido" (planta incorrecta en filtro)
- **Archivos:** `app/(dashboard)/dev-recover/page.tsx` (nuevo), `lib/auth.ts`
- **Descripción:** Recibo existía en Pesquería pero el usuario tenía filtro Allende activo. Se creó página diagnóstico `/dev-recover` (solo admin) que consulta Firestore directamente. Registrada causa raíz: datos con `planta: "Pesquería"` no visibles en vista Allende.
- **Horas estimadas:** 0.5 h

---

### 2026-11-15 (sesión 16) — Dashboard: KPIs Concreto vs Bomba + indicadores + gráficas + trazabilidad

#### 🐛 Fix — Dashboard: cálculo erróneo de ventas Tiro Directo vs Bombeado
- **Archivos:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** Dos iteraciones. Primera: se intentó separar componente precio concreto (precioM3×m3) vs cargo bomba (precioM3Bomba×m3), pero los datos en Firestore tienen precioM3Bomba almacenando el precio COMPLETO del pedido bombeado, no solo el surcharge — resultado incorrecto. Segunda (definitiva): misma lógica que módulo de Reportes — agrupar por tdBom con detección inclusiva `isBomba=(tdBom)=>(tdBom??"").toUpperCase().includes("BOM")`, sumar campo `total` por tipo. Columnas renombradas a "Tiro Directo" / "Bombeado". Ticket = $/m³ por tipo. Verifica automáticamente: Directo+Bombeado=Total.
- **Horas estimadas:** 0.5 h

#### ✨ Mejora — Trazabilidad de datos: dashboard ↔ programación
- **Archivos:** `app/(dashboard)/transporte/programacion/page.tsx`, `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** KPI "Total m³" renombrado a "M³ entregados" y "Total facturado" a "Ventas entregadas" en programación — ahora solo suman fase="Entregado", igual que el dashboard. El subtítulo muestra el total incluyendo pendientes para ver la diferencia. KPI "Ventas mes" del dashboard ahora linkea a programación. Los números del módulo de programación (vista Mes) deben coincidir con los del dashboard.
- **Horas estimadas:** 0.5 h

---

### 2026-11-15 (sesión 16-a) — Dashboard: KPIs Concreto vs Bomba + indicadores + gráficas avanzadas

#### ✨ Mejora — Dashboard: tabla de indicadores del mes (Concreto vs Bomba)
- **Archivos:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** Nueva sección "Indicadores del mes" al estilo del sistema externo: tabla con columnas Total, Concreto y Bomba para ventas ($), m³ despachados, promedio diario, tendencia a fin de mes y ticket promedio. Footer muestra % bombeado vs tiro directo y m³ promedio por pedido.
- **Horas estimadas:** 1 h

#### ✨ Mejora — Dashboard: gráfica "Ventas anuales" (año actual vs anterior)
- **Archivos:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** Reemplazada la gráfica "Ventas últimos 6 meses" por comparativa anual m³ entregados: año actual (rojo) vs año anterior (gris). La carga de datos se amplió de 6 meses a 2 años para soportar la comparativa.
- **Horas estimadas:** 0.5 h

#### ✨ Mejora — Dashboard: gráficas "Más vendidos" y "Bomba vs Tiro Directo"
- **Archivos:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:** Nueva sección con dos gráficas: (1) Top 6 mezclas/resistencias por m³ del mes (barras horizontales), (2) Visualización Bomba vs Tiro Directo con barras de progreso, conteo de pedidos, % y resumen de m³ prom/pedido.
- **Horas estimadas:** 0.5 h

---

### 2026-11-15 (sesión 15) — Obras agrupadas por cliente + paginación en módulos pesados

#### ✨ Mejora — Catálogo de Obras: vista agrupada por cliente
- **Archivos:** `app/(dashboard)/ventas/obras/page.tsx`
- **Descripción:** En lugar de mostrar el mismo cliente en cada fila, las obras ahora se agrupan bajo un encabezado por cliente. Cada grupo muestra el nombre del cliente en negrita con un badge del conteo de obras. Las obras dentro del grupo quedan indentadas con solo nombre, dirección y acciones.
- **Horas estimadas:** 1 h

#### ✨ Mejora — Paginación en módulos pesados (Remisiones + Recibos de concreto)
- **Archivos:**
  - `app/(dashboard)/ventas/remisiones/page.tsx`
  - `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** Implementada paginación SAP-style en los dos módulos con más registros. Footer con selector de filas (25/50/100/200/Todos), contador de registros y controles de página anterior/siguiente. La página se reinicia automáticamente al cambiar filtros.
- **Horas estimadas:** 1.5 h

---

### 2026-11-15 (sesión 14) — Módulo Soporte habilitado + botón flotante + notificación email

#### ✨ Mejora — Módulo Soporte: activación, botón flotante y email
- **Archivos:**
  - `lib/auth.ts`
  - `app/api/soporte/route.ts` (nuevo)
  - `components/SupportFloatingButton.tsx` (nuevo)
  - `app/(dashboard)/layout.tsx`
  - `app/(dashboard)/soporte/page.tsx`
  - `.env.local`
- **Descripción:**
  - `/soporte` agregado a `moduleCatalog` y a `getDefaultModulesForRole()` → ya no aparece bloqueado para operadores
  - Nuevo API route `POST /api/soporte` que envía notificación por email via Resend con HTML estilizado
  - Destinatarios configurables en `SUPPORT_EMAILS` (.env) — por defecto `contacto@lpsoft.mx`; agregar email de Paulina como segundo destinatario
  - `handleNuevoTicket` en página de soporte actualizado para llamar al API route (fire-and-forget)
  - Componente `SupportFloatingButton` — botón circular rojo (auricular) fijo en esquina inferior derecha, visible desde cualquier página excepto `/soporte`
  - Al hacer clic abre el formulario de ticket sobre la pantalla actual con pantalla de éxito ✅
  - Variables documentadas: `RESEND_API_KEY` y `SUPPORT_EMAILS`
- **Horas estimadas:** 2.0 hrs

---

### 2026-11-13 (sesión 13) — Sidebar rediseño + reestructura de módulos

#### ✨ Mejora — Sidebar: diseño JC + nueva estructura de módulos
- **Archivo:** `components/Sidebar.tsx`
- **Descripción:**
  - Rediseño visual basado en el sidebar del proyecto Grupo JC:
    - Gradiente radial rojo-marca en esquina superior izquierda + fade inferior sutil
    - Item activo: `bg-white/[0.09]` + `shadow-[inset...]` (sutil) en lugar de `bg-[#CC2229]` sólido
    - Indicador activo: barra roja lateral izquierda de 3px (igual que JC)
    - User card al pie con avatar de iniciales (gradiente azul→rojo), nombre, rol y botón logout
    - Botón colapsar/expandir con `PanelLeftClose/Open`, estado persistido en `localStorage`
    - Sidebar colapsado: 76px icon-only con tooltips HTML `title`
    - Grupos sin toggle expand/collapse → labels estáticos (más limpio)
    - Ancho: 72 (288px) → 264px
  - **Reestructura de módulos:**
    - Antes: Dashboard+Reportes / Transporte / Administración / Operaciones / CRM / Ventas / Finanzas / Facturación / RRHH / Sistema
    - Después: Inicio (top) / **Programación** (prog. transporte+ventas, recibos, remisiones) / **Transporte** (flota, verificación, unidades, diésel, mantenimiento) / **Ventas & CRM** / **Finanzas** (incluye Facturas CFDI) / **Operaciones** / **RRHH** / **Sistema**
  - Todas las rutas/hrefs existentes conservadas sin cambios
- **Horas estimadas:** 1.5 hrs

---

### 2026-11-13 (sesión 13) — Dashboard rediseño completo

#### ✨ Mejora — Dashboard: tema oscuro + corrección de datos
- **Archivo:** `app/(dashboard)/dashboard/page.tsx`
- **Descripción:**
  - Todos los cards/secciones cambiados de `bg-white` a `bg-[#242424]` para consistencia con el tema oscuro del sistema (antes eran blancos sobre fondo oscuro)
  - Colores de texto: `text-gray-900` → `text-white`, `text-gray-500` → `text-gray-500/400`
  - Bordes: `border-gray-100` → `border-white/10`
  - Badges de estado: variantes light → `bg-*/15 text-*-400` (dark-safe)
  - Gráficas: grid/ejes ajustados para tema oscuro (`stroke="#2a2a2a"`), tooltips con fondo `#1a1a1a`
  - Alerta cartera vencida: `bg-red-50` → `bg-red-500/10`
  - **NETO SIN IVA corregido:** antes usaba campo `incluyeIVA` que casi nunca está marcado → siempre devolvía el mismo valor que Ventas ($0 de IVA). Ahora: `ventasMes / 1.16` (siempre se asume IVA incluido en este negocio)
  - KPI grid reorganizado: de `grid-cols-4` asimétrico → `grid-cols-3` balanceado (Ventas | Cobrado | Por Cobrar / Neto sin IVA | Por Pagar | Flota)
  - Subtítulos más claros: "Por cobrar" = "todos los meses", "Cobrado" = "programaciones marcadas", "IVA 16%: $X" en neto
- **Horas estimadas:** 1.5 hrs

---

### 2026-11-13 (sesión 12) — Bug Permisos OC

#### 🐛 Bug — Permisos OC multiplicaba por m³ cuando debe ser cargo fijo
- **Archivo:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** El campo "Permisos OC" estaba incluido en el factor `txm3` que se multiplica por la cantidad de m³, generando totales incorrectos. Se movió a la suma de cargos fijos (junto con `tuberiaExtra` y `tiempoExtraCosto`). También se actualizó el label de "$/m³" a "$" para reflejar que es un cargo fijo.
- **Horas estimadas:** 0.3

---

### 2026-11-12 (sesión 10) — Pipeline CRM y Nómina

#### ✨ Mejora — Pipeline CRM: KPI cards rediseñados (grid 3 columnas + valores abreviados)
- **Archivo:** `app/(dashboard)/crm/pipeline/page.tsx`
- **Descripción:** Los 6 KPI cards estaban en una fila de 6 columnas (`xl:grid-cols-6`), dejando los valores truncados. Se rediseñaron:
  - Grid cambiado a `grid-cols-2 md:grid-cols-3` (2 filas de 3 cards, con más espacio por card)
  - Valores monetarios abreviados con helper `fmtMoney()`: ≥1M → `$8.1M`, ≥1k → `$Xk`
  - Subtítulo muestra el valor exacto en cada card monetaria
  - Subtítulo "oportunidades" en "En cierre" y "Perdidas"
  - Títulos sin truncar: M³ estimados, En cierre, Ganadas, Perdidas
- **Horas estimadas:** 0.2 hrs

#### ✨ Mejora — Nómina: campos manuales de montos + cálculo automático como "Próximamente"
- **Archivo:** `app/(dashboard)/recursos-humanos/nomina/page.tsx`
- **Descripción:**
  1. **Campos manuales**: Se agregó sección "Montos de nómina" con 5 campos capturables: Sueldo bruto, Neto a pagar, IMSS obrero, ISR retenido, Subsidio al empleo. El botón "Guardar recibo" se activa con solo llenar Sueldo bruto + Neto.
  2. **Cálculo automático griseado**: El botón "Calcular con tablas SAT 2026" se muestra con overlay semitransparente y badge "Cálculo automático · Próximamente". Deshabilitado permanentemente hasta implementar el módulo de tablas SAT.
  3. **`guardar()` actualizado**: Usa `desglose` si existe (futuro), o los montos manuales del formulario.
- **Horas estimadas:** 0.3 hrs

### 2026-11-12 (sesión 9b) — Fixes post-testing Facturama

#### 🐛 Bug — Facturama: `GlobalInformation` faltante para receptor XAXX010101000
- **Archivo:** `lib/facturama.ts` (`buildCfdiPayload`)
- **Descripción:** El SAT exige el nodo `GlobalInformation` cuando el RFC del receptor es `XAXX010101000` (Público en General). Sin él, el CFDI es rechazado. Se agregó condicionalmente: `Periodicity: "01"`, `Months: MM` (mes actual con cero inicial), `Year: YYYY`.
- **Horas estimadas:** 0.1 hrs

#### 🐛 Bug — TypeScript: tipo `FmDoctoRelacionado` sin campo `Taxes`
- **Archivo:** `lib/facturama.ts`
- **Descripción:** El agente de sandbox agregó `Taxes: [...]` a los objetos `FmDoctoRelacionado` en `buildComplementoPayload` pero no actualizó la interfaz TypeScript. Se corrigió añadiendo `Taxes?: FmTax[]` al tipo `FmDoctoRelacionado`. El compilador (`npx tsc --noEmit`) pasó limpio tras el fix.
- **Horas estimadas:** 0.05 hrs

### 2026-11-12 (sesión 9) — Testing y corrección de integración Facturama

#### 🐛 Bug — Facturama: endpoints de descarga PDF/XML incorrectos
- **Archivo:** `lib/facturama.ts` (`obtenerPdfBase64`, `obtenerXmlBase64`)
- **Descripción:** Los endpoints `/api-lite/3/cfdis/{id}/pdf/issued` y `/api-lite/3/cfdis/{id}/xml/issued` retornaban 404 siempre. Corregidos a `/Cfdi/pdf/issuedLite/{id}` y `/Cfdi/xml/issuedLite/{id}` (confirmado que responden HTTP 200 con contenido base64).
- **Horas estimadas:** 0.1 hrs

#### 🐛 Bug — Facturama: endpoint de cancelación incorrecto
- **Archivo:** `lib/facturama.ts` (`cancelarCfdi`)
- **Descripción:** El endpoint de cancelación `/api-lite/3/cfdis/{id}?type=issued` retornaba 404. Corregido a `/Cfdi/{id}?type=issuedLite` (igual que vocare).
- **Horas estimadas:** 0.05 hrs

#### 🐛 Bug — Facturama: `buildComplementoPayload` usaba formato incorrecto para CFDI tipo P
- **Archivo:** `lib/facturama.ts` (`buildComplementoPayload`)
- **Descripción:** 3 errores en el payload de complemento de pago:
  1. Usaba `Complement` (inglés) en vez de `Complemento` (español) → API no reconocía el nodo
  2. Incluía `Items` → la API de Facturama rechaza items en CFDI tipo P ("No deben existir items")
  3. Incluía `Currency: "XXX"` a nivel raíz → la API rechaza Currency en CFDI tipo P
  También se agregaron `Taxes` en `RelatedDocuments` (IVA trasladado), requerido para TaxObject "02".
- **Horas estimadas:** 0.3 hrs

#### 🐛 Bug — Facturama Nómina: Curp del emisor enviado para Persona Moral
- **Archivo:** `app/api/facturama/timbrar-nomina/route.ts`
- **Descripción:** El campo `Curp` en `Payroll.Issuer` se enviaba como `""` siempre, pero cuando el emisor es Persona Moral (ej. SA de CV), el SAT rechaza la nómina con "Como persona moral no debe existir el CURP". Corregido para solo incluir `Curp` si `body.curpEmisor` es no vacío.
- **Horas estimadas:** 0.1 hrs

#### 🐛 Bug — Facturama Nómina: endpoint de descarga PDF incorrecto
- **Archivo:** `app/api/facturama/timbrar-nomina/route.ts`
- **Descripción:** El endpoint `/api-lite/3/cfdis/{id}/pdf/payroll` retorna 404. Corregido a `/Cfdi/pdf/issuedLite/{id}`.
- **Horas estimadas:** 0.05 hrs

#### 🔧 Ajuste — `.env.local`: activar sandbox de Facturama para testing
- **Archivo:** `.env.local`
- **Descripción:** `FACTURAMA_SANDBOX` cambiado de `false` a `true` para que el ERP apunte al sandbox durante desarrollo y pruebas. Cambiar a `false` solo en producción.
- **Horas estimadas:** 0.01 hrs

#### ✨ Mejora — Validación del payload de Nómina confirmada en sandbox
- **Descripción:** Se probaron los 4 tipos de CFDI directamente contra el sandbox de Facturama (`apisandbox.facturama.mx`) con los CSDs registrados (LOLR790822SG4 y GJL130308N34):
  - **CFDI Ingreso** ✅ — UUID: `2265d1e6-d31b-42f0-a161-1b1e5dcade76`
  - **CFDI Egreso (Nota de crédito)** ✅ — UUID: `b8c45757-b9c7-455e-bb38-b693d10b1e95`
  - **Complemento de Pago** ✅ — UUID: `90542702-2d30-4050-9da8-d741f687a94f` (corregido payload)
  - **CFDI Nómina** ✅ — UUID: `c4cd3345-9281-4b66-a0d0-73c6b04701ef` (CP correcto del empleado: 64480)
  - Nota: cuando el receptor es XAXX010101000, se requiere nodo `GlobalInformation` con `Periodicity/Months/Year`
- **Horas estimadas:** 1.5 hrs

### 2026-11-12 (sesión 8)

#### ✨ Mejora — Recibos de Concreto: modal de opciones de impresión (1 por hoja / 2 por hoja)
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** Se eliminó el toggle "Hoja completa / Media hoja" del header. Ahora al presionar **Imprimir** aparece un modal limpio con dos opciones visuales:
  - **1 por hoja** — carta horizontal (igual que antes: recibo completo landscape)
  - **2 por hoja** — carta vertical, original + copia con línea de corte punteada
  - Cada opción tiene un ícono SVG que representa el layout de la hoja
  - Al seleccionar, configura el tamaño e imprime inmediatamente (sin paso extra)
  - Modal con backdrop blur, cierra con Esc o clic fuera
- **Horas estimadas:** 0.25 hrs

#### ✨ Mejora — Recibos de Concreto: media hoja imprime 2 copias en una sola hoja carta
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** El modo "Media hoja" ya no imprime en 5.5×8.5" (media hoja sola). Ahora imprime DOS copias del recibo en una sola hoja carta portrait (letter portrait):
  - Primera mitad: **ORIGINAL — CLIENTE**
  - Línea punteada de corte con tijera ✂
  - Segunda mitad: **COPIA — EMPRESA**
  - El contenido del recibo se extrajo a una función local `receiptBody(label?)` para renderizarse dos veces sin duplicar código
  - Tamaño de página actualizado: `5.5in 8.5in portrait` → `letter portrait`
  - Hoja completa sigue igual: landscape letter con un solo recibo
- **Horas estimadas:** 0.5 hrs

#### ✨ Mejora — Caja Chica: responsable ligado a cuenta del sistema + control de acceso + filtros + bitácora
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:**
  1. **Responsable = cuenta del sistema**: El campo "Responsable" en el modal de nueva/editar caja ahora es un `<select>` que muestra todos los usuarios activos del sistema (nombre + email). Se guarda `responsableEmail` en Firestore junto con `responsable` (nombre para display).
  2. **Control de acceso**: Administradores ven todas las cajas. Usuarios tipo `operador` solo ven las cajas asignadas a su correo (`responsableEmail === session.email`). Las cajas sin asignar también las ve solo el admin.
  3. **Filtros profesionales con etiquetas**: Rediseñados en dos filas:
     - Fila 1: buscador (folio/descripción/entrega) + botón "Limpiar filtros" + contador de resultados
     - Fila 2: **Estado** · **Categoría** · **Período** (desde–hasta) con etiquetas claras
  4. **Bitácora de movimientos**: Nueva sección colapsable al final de cada caja que muestra un timeline cronológico inverso con TODOS los eventos:
     - ↓ Fondos recibidos (distribuciones)
     - · Gasto registrado (creadoEn)
     - ✓ Gasto aprobado (aprobadoEn + aprobadoPor)
     - ✗ Gasto rechazado (rechazadoEn + motivoRechazo)
- **Horas estimadas:** 1.5 hrs

#### ✨ Mejora — Caja Chica: tarjetas KPI clickeables con panel de detalle y origen de datos
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Las 3 tarjetas de la caja principal ahora son clickeables. Al tocar una se abre un panel explicativo que muestra de dónde viene ese número:
  - **Entradas de efectivo** → explica que viene del módulo de Efectivo, muestra conteo de recibos entregados vs pendientes
  - **Total egresos** → muestra los dos componentes: egresos directos de efectivo + distribuciones a cajas chicas con tabla detalle (fecha, caja, concepto, monto)
  - **Saldo disponible** → muestra la fórmula completa: Entradas − Egresos − Cajas = Saldo
  - Tocar la misma tarjeta dos veces cierra el panel; hay botón "✕ cerrar"
  - También se renombró "Comprometido" → "Total egresos"
- **Horas estimadas:** 0.5 hrs

#### 🐛 Fix — Caja Chica: datos de Caja Principal solo de la planta activa
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** La Caja Principal estaba jalando efectivo de TODAS las plantas (mostraba ~$9M de toda la empresa). Se importó y aplicó `filterByPlanta` del módulo de efectivo para que los totales cuadren con los que muestra ese módulo. Ahora solo muestra los recibos de la planta seleccionada en el selector global.
- **Horas estimadas:** 0.25 hrs

#### 🐛 Fix — Caja Chica: entradas solo cuentan recibos realmente entregados
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** `totalEfectivoEntradas` sumaba TODOS los recibos incluyendo los que aún no han sido abonados. Se agregó filtro `r.entregado === true` para solo contar el efectivo que ya fue físicamente entregado a la empresa. Esto alinea la lógica con la del módulo de efectivo.
- **Horas estimadas:** 0.25 hrs

### 2026-11-12 (sesión 7)

#### ✨ Mejora — Caja Chica: alineación con Excel existente (CAJA CHICA.xlsx)
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`, `components/Sidebar.tsx`, `lib/auth.ts`
- **Descripción:** Se revisó el Excel de trabajo actual y se alinearon los campos para que no se pierda ninguna columna:
  - **"Responsable" → "Entrega"**: renombrado en form, tabla, modal de rechazo y buscador (igual al Excel)
  - **"Tipo Comprobante" dropdown → "Soporte" SI/NO**: simplificado igual que el Excel (no dropdown largo)
  - **"No. Comprobante" → "No. Ticket"**: renombrado para coincidir con columna Excel
  - **Columna SOBRANTE**: agregada a la tabla — saldo corriente calculado tras cada gasto aprobado (rojo si negativo)
  - CSV de exportación actualizado: cabeceras ENTREGA, SOPORTE, NO.TICKET igual que el Excel
  - Sidebar: módulo Caja Chica agregado a sección Operaciones (antes no aparecía = "sale bloqueado")
  - auth.ts: `/operaciones/caja-chica` agregado al catálogo de módulos y permisos por defecto
- **Horas estimadas:** 0.75 hrs

### 2026-11-12 (sesión 6)

#### ✨ Mejora — Caja Chica: rastreo profesional completo
- **Archivo:** `app/(dashboard)/operaciones/caja-chica/page.tsx`
- **Descripción:** Rewrite completo con trazabilidad total de dinero:
  - **Timestamps en gastos**: `creadoEn` (ISO) se guarda al registrar; `aprobadoEn` + `aprobadoPor` al aprobar; `rechazadoEn` + `rechazadoPor` + `motivoRechazo` al rechazar
  - **Botón Rechazar** en gastos en revisión: abre modal con campo motivo (obligatorio), cambia estado a "Rechazado", queda registrado en Firestore con trazabilidad completa
  - **Folios secuenciales por caja/mes**: formato `{PREFIX}-{YYMMM}-{NNN}` (ej. `ALL-2611-001`) en lugar de timestamp
  - **Filtros de fecha** (Desde / Hasta) en la barra de filtros, con botón para limpiar; filtra por ISO de la fecha del gasto
  - **Arqueo de caja**: tarjeta KPI clickable que expande panel; input para efectivo físico contado; calcula diferencia vs saldo sistema con badge verde (cuadra) o rojo (faltante/sobrante)
  - **Exportar CSV**: botón en la barra superior y en el encabezado de la tabla; incluye todos los campos de rastreo (creadoEn, aprobadoEn, motivoRechazo); BOM UTF-8 para acentos
  - **KPI "Rechazados"**: nueva tarjeta junto a En revisión y Aprobados; clickable para filtrar
  - **Totales en pie de tabla**: fila tfoot con suma de montos de los gastos filtrados
  - **Columna de estado mejorada**: muestra fecha de aprobación (mes corto) y motivo de rechazo truncado con tooltip
  - **Filtro "Rechazado"** agregado al dropdown de estado
- **Horas estimadas:** 2 hrs

### 2026-11-12 (sesión 5)

#### 🐛 Bug — Nómina timbrado: payload incorrecto para API Facturama multiemisor
- **Archivos:** `app/api/facturama/timbrar-nomina/route.ts`, `lib/facturama.ts`, `app/(dashboard)/recursos-humanos/nomina/page.tsx`
- **Descripción:** El endpoint y la estructura del payload de nómina eran incorrectos. Se identificaron y corrigieron 7 errores:
  1. Endpoint `/api/3/cfdis` → `/api-lite/3/cfdis` (igual que facturas regulares)
  2. Faltaba `NameId: "16"` (identificador Facturama para nómina)
  3. `Payroll:` directo → `Complemento: { Payroll: { ... } }`
  4. `Earnings: [...]` → `Perceptions: { Details: [...] }` con `PerceptionType`, `Code`
  5. `Deductions: [...]` → `Deductions: { Details: [...] }` con `DeduccionType`, `Code`
  6. Faltaba `OtherPayments: [{ OtherPaymentType: "002", EmploymentSubsidy: {...} }]` (obligatorio SAT para RegimeType "02")
  7. `PaymentForm: "99"` → eliminado (nómina no lleva forma de pago)
  8. Corregido mapeo de periodicidades: quincenal "03"→"04", mensual "04"→"05"
  9. Nuevos campos agregados al payload: `curpEmisor`, `registroPatronal`, `subsidioEmpleo`, `salarioDiario`, `salarioBase`, `fechaInicioLaboral`, `Folio` (timestamp)
  10. `EmisorFm` ampliado con `curp` y `registroPatronal`
- **Estado:** Estructura verificada en sandbox. Validación final pendiente con RFC real de empleado (SAT valida l_RFC contra catálogo activo incluso en sandbox).
- **Horas estimadas:** 2.5 hrs

### 2026-11-11 (sesión 4)

#### ✨ Mejora — Caja Chica: arquitectura completa con caja principal y cajas chicas dinámicas
- **Archivos:** `app/(dashboard)/operaciones/caja-chica/page.tsx`, `lib/db.ts`
- **Descripción:** Rewrite completo del módulo con arquitectura de fondos:
  - **Caja Principal**: saldo calculado de forma automática como `entradas efectivo − salidas efectivo − distribuido a cajas chicas`
  - **Cajas chicas dinámicas**: admin crea, edita y desactiva cajas; nombre, planta y responsable libres
  - **Distribución de fondos**: desde la caja principal se distribuye dinero a cada caja chica con trazabilidad (fecha, concepto, autoriza)
  - **Tabs de cajas**: la caja principal + cada caja chica como tab, con saldo visible en el tab
  - **Resumen en principal**: tabla con todas las cajas, recibido/gastado/saldo por caja y link a su detalle
  - **Historial de distribuciones**: tabla cronológica de movimientos en la vista principal
  - **Formulario funcional**: todos los campos con inputs libres (monto, descripción, responsable)
  - **Botón Aprobar operativo**: actualiza estado en Firestore
  - Nuevas colecciones Firestore: `cajasConfig`, `cajasDistribuciones`
- **Horas estimadas:** 2.5 hrs

### 2026-11-10 (sesión 3)

#### ✨ Mejora — Reportes: M³ por tipo de entrega con costo total
- **Archivo:** `app/(dashboard)/reportes/page.tsx`
- **Descripción:** La card "M³ por tipo de entrega" ahora incluye una mini tabla debajo de la gráfica con columnas: Tipo · M³ · Pedidos · Total ($). Permite ver de un vistazo cuánto se factura por entrega directa vs bomba.
- **Horas estimadas:** 0.5 hrs

#### 🐛 Bug — Programación Ventas: filtro de días no aplicaba a la tabla de pedidos
- **Archivo:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:** `pedidosFiltrados` (la tabla principal "Todos mis pedidos") ignoraba el `diaActivo`. Al cambiar el día con ← →, la tabla no se actualizaba. Ahora filtra primero por `diaActivo` y luego por búsqueda de texto.
- **Horas estimadas:** 0.25 hrs

#### ✨ Mejora — CRM Pipeline: cierre de oportunidades (Ganado/Perdido)
- **Archivo:** `app/(dashboard)/crm/pipeline/page.tsx`, `lib/crmPipeline.ts`
- **Descripción:** Implementado sistema de cierre tipo CRM profesional:
  - Cada card muestra botones "Ganada" (verde) y "Perdida" (rojo)
  - Modal de confirmación con campo de motivo de pérdida (opcional)
  - Toggle "Ver cerradas" para acceder al historial de oportunidades cerradas
  - Vista de cerradas: lista con estado, motivo, valor y botón "Reactivar"
  - KPIs ampliados: Pipeline, Ponderado, M³, En cierre, Ganadas ($), Perdidas (count)
  - Campo `estado?: "activo" | "ganado" | "perdido"` + `fechaCierre` + `motivoPerdida` en el modelo
- **Horas estimadas:** 2 hrs

#### ✨ Mejora — Recibos de Concreto: selector de tamaño de hoja (completa / media)
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** Toggle "Hoja completa / Media hoja" en el encabezado del módulo. Media hoja imprime en 5.5 × 8.5 pulgadas (portrait), hoja completa en letter landscape. El ancho del layout de impresión se ajusta automáticamente (980px → 520px para media hoja).
- **Horas estimadas:** 0.5 hrs

#### ✨ Mejora — Recibos de Concreto: envío de PDF adjunto por WhatsApp
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** El botón WhatsApp ahora genera un PDF real del recibo usando html2canvas + jsPDF y lo envía como adjunto:
  - En móvil (iOS/Android): abre el share nativo del sistema con el PDF adjunto
  - En escritorio sin soporte nativo: descarga el PDF automáticamente y abre WhatsApp Web con el mensaje de texto + nota para adjuntar el PDF descargado
  - Respeta el tamaño de hoja seleccionado (completa o media hoja)
- **Horas estimadas:** 1.5 hrs

### 2026-11-10 (sesión 2)

#### ✨ Mejora — CXC y CXP: paginación SAP y filtro por mes actual
- **Archivo:** `components/finanzas/SatAccountsPage.tsx`
- **Descripción:**
  - El filtro de mes ahora arranca en el **mes actual** (antes era "Todos") — reduce el volumen inicial de datos mostrados de forma dramática
  - Añadido selector de **filas por página**: 25 / 50 / 100 / Todos (default: 50)
  - Añadido **pie de paginación estilo SAP**: "1–50 de 240 registros · Página 1 / 5" con botones ← →
  - La página se reinicia a 1 automáticamente al cambiar cualquier filtro
  - El mes actual siempre aparece como opción en el selector de mes (aunque no tenga registros aún), para que el dropdown muestre el valor correcto
- **Impacto:** La tabla que antes renderizaba todos los registros de todos los tiempos ahora muestra solo los 50 más recientes del mes en curso → carga significativamente más rápida
- **Horas estimadas:** 1 hr

### 2026-11-10

#### ✨ Mejora — Programación Ventas: nuevos campos y mejoras de captura
- **Archivo:** `app/(dashboard)/ventas/programacion/page.tsx`
- **Descripción:**
  - Campo "Para qué es el pedido" con chips (Losa, Cimentación, Columnas, Trabe, Muro, Firme, Otro) + texto libre
  - Campo M³ vacíos junto a M³ solicitados (para seguimiento de metros no entregados)
  - Campo Tiempo extra ($) en sección Extras — se suma automáticamente al total del pedido
  - Teléfono se autocompleta al seleccionar cliente si ya tiene número registrado en CRM
  - Hora de entrega con indicador visual "(24 hrs)" para evitar confusión AM/PM
- **Horas estimadas:** 2 hrs

#### ✨ Mejora — Inventarios: acceso igualitario por módulo
- **Archivo:** `app/(dashboard)/operaciones/inventario/page.tsx`
- **Descripción:** Los botones "Capturar manualmente", "← Traer stock del mes anterior", "Existencia inicial" y el modal de existencia estaban restringidos a un único email hardcodeado (`SUPERADMIN`). Se eliminó la restricción para que todos los usuarios con acceso al módulo vean las mismas opciones.
- **Impacto:** Usuarios como AZLY ARELY CANTU GUERRERO ahora pueden capturar existencias sin depender del administrador.
- **Horas estimadas:** 0.5 hrs

---

## Noviembre 2026 (inicio de mes)

### 2026-11-03

#### ✨ Mejora — Recibos de Concreto: soporte multi-producto
- **Archivos:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`, `lib/concreteReceipts.ts`
- **Descripción:** Rewrite completo del módulo de recibos. Nuevas capacidades:
  - Múltiples productos por recibo (distintas resistencias y tipos de suministro)
  - Aditivos con dosificación por m³ (impermeabilizante, acelerante, fibra, color)
  - Renglones libres de extras (maniobras, tubería, tiempo extra, etc.)
  - Servicio de bomba con mínimo de m³ configurable
  - Metros vacíos como concepto opcional
  - Impresión profesional: solo muestra secciones con valores (sin $0.00 ni renglones vacíos)
  - 5 condiciones del servicio al pie del recibo
  - Migración automática de recibos antiguos al nuevo formato
- **Horas estimadas:** 8 hrs

#### ✨ Mejora — Recibos de Concreto: ajuste de firma en impresión
- **Archivo:** `app/(dashboard)/ventas/recibos-concreto/page.tsx`
- **Descripción:** Se eliminó la columna "NOMBRE Y FIRMA DE QUIEN ELABORA / RECIBE" del impreso. Se agregó espacio en blanco (height: 36) encima de la línea de firma de conformidad para que haya espacio físico para firmar.
- **Horas estimadas:** 0.25 hrs

#### ✨ Mejora — Reportes: filtros SAP en tabla de detalle de pedidos
- **Archivo:** `app/(dashboard)/reportes/page.tsx`
- **Descripción:** Se reemplazó la interacción "click en gráfica para filtrar" (drill) por filtros dropdown estilo SAP: Cliente, Vendedor, Resistencia, Tipo de suministro. Incluye contador de filtros activos y botón "Limpiar". Los filtros se resetean al cambiar de período o tab.
- **Horas estimadas:** 3 hrs

#### 🔧 Ajuste — Reportes: precio promedio/m³
- **Archivo:** `app/(dashboard)/reportes/page.tsx`
- **Descripción:** Se ajustó el KPI "Precio promedio/m³" para usar `totalIngresos / totalM3`, incluyendo bomba y extras en el cálculo (refleja el ingreso real por m³ despachado).
- **Horas estimadas:** 0.25 hrs

---

## Resumen del período

| Categoría | Cantidad | Horas estimadas |
|---|---|---|
| ✨ Mejoras | 13 | ~24.75 hrs |
| 🔧 Ajustes | 1 | ~0.25 hrs |
| 🐛 Bugs | 4 | ~3.25 hrs |
| **Total** | **18** | **~28.25 hrs** |

---

*Este archivo se actualiza con cada sesión de trabajo.*
