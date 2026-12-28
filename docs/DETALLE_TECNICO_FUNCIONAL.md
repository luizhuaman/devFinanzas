# DevFinanzas — Detalle Técnico y Funcional

> **Versión:** MVP 1.0
> **Fecha:** 2026-12-14
> **Estado:** desplegado en producción (Vercel + Supabase)
> **Repositorio:** `https://github.com/luizhuaman/devFinanzas` (rama `master`)
> **Producción:** `https://devfinanzas.vercel.app` · **API:** `https://devfinanzas-api.vercel.app`

Documentos relacionados:
- [`ARQUITECTURA.md`](./ARQUITECTURA.md) — arquitectura detallada y diagramas.
- `USUARIOS_CREDENCIALES.md` — credenciales y datos operativos (archivo **no versionado**, incluido en `.gitignore`).

---

## 1. Resumen ejecutivo

**DevFinanzas** es una plataforma web **mobile-first** para gestionar un portafolio personal de inversiones: permite registrar acciones locales y extranjeras, organizarlas en portafolios y visualizar el desempeño (valor actual, costo, P&L y rentabilidad) mediante un dashboard interactivo.

El **MVP** entregado incluye:
- Registro e inicio de sesión con sesión persistente (JWT access + refresh).
- Gestión de portafolios por usuario (listar y crear).
- Dashboard con KPIs, distribución por activo y comparativa Local vs Extranjero.
- Catálogo de activos, transacciones y precios (modelo de datos + seed; CRUD pendiente).
- Tema claro/oscuro con ícono de cambio y persistencia.
- Interfaz responsive: bottom-nav en móvil y sidebar plegable (rail de íconos con logo `DF`) en escritorio.
- Despliegue productivo en **Vercel** (front + API) y **Supabase** (PostgreSQL).

---

## 2. Stack tecnológico

| Capa | Tecnología | Versión (rango) | Notas |
|---|---|---|---|
| Frontend | React | `^19.2.8` | SPA con hooks |
| Bundler | Vite | `^8.3.0` (instalado 8.4.2) | Puerto dev `5180` |
| Gráficos | Recharts | `^2.15.0` (instalado 2.15.4) | Pie + Bar con `ResponsiveContainer` |
| Iconos | lucide-react | `^1.45.0` | Moon/Sun, Chevron, navegación |
| Estilos | CSS propio | — | Variables CSS, mobile-first, temas |
| Backend | Node.js + Express | Express `^4.21.2` | Puerto dev `5001` |
| DB driver | `pg` | `^8.13.1` | `Pool`, SSL opcional, `PG_POOL_MAX` |
| Auth | `jsonwebtoken` + `bcryptjs` | `^9.0.2` / `^2.4.3` | Access + refresh |
| CORS | `cors` | `^2.8.5` | Lista blanca + previews Vercel |
| Config | `dotenv` | `^16.4.5` | `.env` local / env vars Vercel |
| Base de datos | PostgreSQL | 17 local / Supabase | Prod vía Transaction pooler `:6543` |
| Deploy | Vercel + Supabase | — | 2 proyectos Vercel + GitHub |

---

## 3. Módulos funcionales

| Módulo | Descripción | Estado MVP |
|---|---|---|
| **Autenticación** | Registro, login, refresh de token, sesión persistente, logout. | ✅ Implementado |
| **Portafolios** | Listar y crear portafolios por usuario (scoped). | ✅ Implementado (GET/POST) |
| **Activos** | Catálogo de instrumentos (símbolo, tipo, mercado local/extranjero, bolsa, moneda). | 🟡 Datos/seed; sin CRUD/UI |
| **Transacciones / Efectivo / Dividendos** | Detalle de portafolio con posiciones, movimientos y dividendos; alta de compras/ventas (descontando/abonando efectivo), depósitos/retiros PEN/USD y dividendos en acciones liberadas o efectivo PEN/USD. Comisiones y costos calculados automáticamente desde la plantilla del broker. | ✅ Implementado |
| **Plantillas** | Brokers con plantillas versionadas por fecha de vigencia; cada versión configura por moneda (`PEN`/`USD`) `%` comisión compra/venta, costo fijo de operación, `%` impuesto y costos fijos depósito/retiro. Cada portafolio usa el broker y la versión vigente a la fecha del movimiento. | ✅ Implementado |
| **Precios** | Precios de cierre por activo y fecha para valuación. | 🟡 Modelo + seed; sin API/UI |
| **Dashboard** | Rendimiento de todas las inversiones por moneda y broker: evolución del portafolio por periodo (Semana/Mes/Año/Total), TWR con explicación, resumen por moneda y por broker. | ✅ Implementado |
| **Noticias** | Noticias financieras globales desde BD (búsqueda, categoría, “Mis activos”), alimentadas por RSS de Yahoo Finance, CNBC, MarketWatch, WSJ Markets, Investing.com, Nasdaq y The Motley Fool. | ✅ Implementado (sin pestaña de eventos) |
| **Calendar** | Calendario mensual de eventos de resultados, dividendos, juntas y otros, con filtros por tipo y “Mis activos”; alimentado por Alpha Vantage, Yahoo, SEC EDGAR, SMV y BVL. | ✅ Implementado (módulo independiente) |
| **Conocimiento** | Biblioteca de conceptos y guías de inversión (módulo informativo en preparación). | ✅ Módulo base |
| **Declarito IA** | Asistente financiero con IA (módulo informativo “Próximamente”, sin backend de IA aún). | ✅ Módulo base |
| **Mercado** | Cotizaciones en línea de acciones principales NYSE (Yahoo Finance) y BVL (TradingView scanner), con watchlist, alta de símbolos y columna **Fair value** con rango y pop-up de detalle. | ✅ Implementado (actualización cada 5 min + refresco manual) |
| **Valoración** | Fair value por acción (promedio de 12 modelos TTM: 6 múltiplos + 6 DCF), rango mínimo–máximo, detalle de modelos, fundamentales y supuestos editables por usuario. Snapshots persistidos en BD. | ✅ Implementado (NYSE; BVL sin fundamentales) |
| **Perfil** | Datos del usuario y cierre de sesión. | ✅ Implementado |
| **Tema** | Claro/oscuro persistente con ícono luna/sol. | ✅ Implementado |
| **Navegación** | Sidebar plegable (desktop) + bottom-nav (móvil). | ✅ Implementado |

---

## 4. Roles y permisos

- **Roles del modelo:** `inversor` (por defecto) y `admin` (`CHECK` en `usuarios.rol`).
- **Aislamiento de datos:** las consultas de portafolios y dashboard filtran por `usuario_id` del token (`req.user.id`). No se usa Row Level Security de Supabase; el control se aplica en la API.
- **Endpoints protegidos:** requieren `Authorization: Bearer <accessToken>` vía middleware `authenticate`.
- `admin` existe en el esquema pero el MVP no expone UI/permisos diferenciados.

---

## 5. Reglas de negocio

### 5.1 Valuación del portafolio (dashboard)
Para el usuario autenticado:
1. Se toman sus portafolios.
2. Para cada activo con transacciones:
   - `cantidad_neta = Σ(compras) − Σ(ventas)` (los dividendos no alteran cantidad).
   - `costo_neto = Σ(compra: cantidad × precio + comisión) − Σ(venta: cantidad × precio − comisión)`.
   - `precio_actual` = último `precio_cierre` por `fecha` para el activo.
   - `valor_actual = cantidad_neta × precio_actual`.
3. Se conservan solo posiciones con `cantidad_neta > 0`.
4. Totales:
   - `valor_actual = Σ valor_actual`
   - `costo = Σ costo_neto`
   - `pnl = valor_actual − costo`
   - `rentabilidad_pct = pnl / costo × 100` (si `costo > 0`)

### 5.2 Moneda (limitación conocida)
- El seed usa **USD** para todos los activos (incluido `ALICORC1`, marcado como `local`/BVL).
- Existe la columna `transacciones.tipo_cambio`, pero **no se aplica conversión FX** aún. Queda para una fase posterior.

### 5.3 Sesión
- `accessToken` (JWT, TTL `30m`) y `refreshToken` (JWT, TTL `30d`).
- Se almacenan en `localStorage` (`df_access`, `df_refresh`) para **recordar sesión** (requisito móvil).
- Ante un `401`, el cliente intenta `POST /api/auth/refresh` una vez y reintenta la petición original.
- Logout limpia tokens localmente (no hay revocación server-side).

---

## 6. Flujos funcionales

### 6.1 Registro
1. Usuario completa nombre, email, contraseña (≥ 6 caracteres).
2. `POST /api/auth/register` valida, normaliza email a minúsculas, verifica duplicado (`409`), hashea con bcrypt (cost 10) e inserta.
3. Devuelve `201` con `user` + `accessToken` + `refreshToken`; el front guarda tokens y entra al dashboard.

### 6.2 Login
1. `POST /api/auth/login` con email/password.
2. Compara hash con `bcrypt.compare`; si falla o usuario inactivo → `401`.
3. Devuelve `user` + tokens; el front redirige a `#/dashboard`.

### 6.3 Carga inicial de sesión
1. `AuthProvider` monta y llama `authApi.me()` si existe algún token.
2. Si el access expiró, `request()` dispara `refresh()` y reintenta `me()`.
3. Si todo falla, limpia tokens y muestra Login.

### 6.4 Crear portafolio
1. En `#/portafolios`, el usuario escribe un nombre y selecciona un broker que ya tenga al menos una plantilla con costos configurados (`plantilla_monedas`). Si no existe ninguno, la creación queda bloqueada y se muestra enlace a `#/plantillas`.
2. `POST /api/portafolios` exige `broker_id` y valida que el broker exista y tenga al menos una plantilla con costos; inserta con `usuario_id` del token (moneda base por defecto `USD`).
3. La vista recarga la lista (`GET /api/portafolios`).

### 6.5 Dashboard (Rendimiento)
1. `GET /api/dashboard?periodo=semana|mes|ano|total&moneda=USD|PEN` calcula:
   - `por_moneda`: valor actual, efectivo, invertido, ganancia y rentabilidad % por moneda (sin conversión FX).
   - `por_broker`: portafolios y métricas por moneda agrupadas por broker (incluye “Sin broker”).
   - `historial`: serie diaria/semanal de valor del portafolio en la moneda seleccionada (precios de cierre disponibles) con flujos externos.
   - `resumen_periodo`: valor actual, inversión neta, ganancia aprox., rendimiento simple y **TWR** (rentabilidad ponderada por tiempo, elimina el efecto de depósitos/retiros).
2. El front muestra: selector PEN/USD, tarjeta “Evolución de tu portafolio” con gráfico y periodos, tarjeta Rendimiento TWR con modal explicativo (“¿Cómo calculamos tu rendimiento?”), resumen por moneda y rendimiento por broker.

### 6.6 Tema y menú
- Ícono luna/sol alterna `data-theme` en `<html>` y persiste en `localStorage` (`df_theme`).
- Flecha `‹`/`›` pliega el sidebar de 250px a 72px mostrando solo íconos y el logo resumido `DF` (D en color texto, F en azul); persiste en `localStorage` (`df_sidebar`).

### 6.7 Noticias y Calendar
- **Noticias** (`#/noticias`): solo noticias; búsqueda, filtro por categoría y “Mis activos”. La sincronización externa se ejecuta con `npm run db:sync:noticias` o `POST /api/noticias/sync` (protegido por `NOTICIAS_SYNC_SECRET`) y consume RSS de Yahoo Finance (por símbolo), CNBC, MarketWatch, WSJ Markets, Investing.com, Nasdaq y The Motley Fool. Los duplicados se evitan por URL normalizada.
- **Calendar** (`#/calendar`): módulo independiente con el calendario mensual de eventos (`EventosCalendario`), navegación por mes, filtros tipo/“Mis activos” y detalle del día. Ya no hay pestañas `Noticias | Eventos` dentro de Noticias.
- **Conocimiento** (`#/conocimiento`) y **Declarito IA** (`#/declarito-ia`): nuevos módulos informativos; Declarito IA queda como base visual “Próximamente”.
- La bottom-nav móvil admite los 9 módulos con desplazamiento horizontal; el sidebar muestra todos.


1. El ítem **Noticias** (icono `Newspaper`) se ubica en el menú entre Portafolios y Movimientos (sidebar y bottom-nav) y abre `#/noticias`.
2. `NoticiasView` consume `GET /api/noticias` con los filtros activos:
   - `q` (búsqueda con debounce de 300 ms sobre título, resumen, fuente y símbolo),
   - `categoria` (`Todos` o una de `Empresas`, `Economía`, `Mercados`, `Política`, `Tecnología`),
   - `misActivos=true` (solo noticias cuyo `simbolo` coincide con activos de los portafolios del usuario).
3. El backend devuelve `{ noticias, categorias, total }` ordenado por `fecha_publicacion DESC`; el front muestra cards con símbolo, fuente/fecha, categoría, título (enlace si hay `url`) y resumen.
4. La pestaña **Eventos** está habilitada y muestra `EventosCalendario`: navegación mensual (anterior/siguiente/Hoy), cuadrícula lunes-domingo, indicadores por tipo, panel de detalle del día, filtro por tipo y checkbox “Mis activos”. Consume `GET /api/eventos?mes=YYYY-MM&tipo=...&misActivos=true`.
5. Los eventos se alimentan desde una tabla propia (`eventos`) mediante `npm run db:sync:eventos`: Alpha Vantage (resultados futuros), Yahoo Finance (resultados estimados y dividendos), SEC EDGAR (resultados/estados financieros pasados), SMV SIMV (BVL: resultados, dividendos, hechos de importancia y juntas) y BVL DataOnDemand (`issuers/{companyCode}/value`: fechas de entrega de dividendos/beneficios por emisor). Solo se aceptan símbolos de `mercado_simbolos` (`nyse`/`bvl`); al agregar un símbolo desde Mercado (`POST /api/mercado/simbolos`) se dispara una carga full de eventos para ese símbolo.
6. La carga inicial cubre `EVENT_SYNC_INICIAL_DESDE` → `EVENT_SYNC_INICIAL_HASTA` (`2026-09-01` → `2027-03-30`). El scheduler interno ejecuta sincronizaciones incrementales lunes-viernes a las `10:00`, `13:00` y `17:00` (`America/Lima`); `POST /api/eventos/sync` con `x-sync-secret` permite cron externo.
7. La UI muestra únicamente las pestañas `Noticias` y `Eventos`; la antigua pestaña Ranking fue retirada.

### 6.8 Mercado
1. El ítem **Mercado** (icono `TrendingUp`) se ubica en el menú entre Noticias y Movimientos y abre `#/mercado`.
2. `MercadoView` carga `GET /api/mercado?mercado=nyse|bvl`; la última pestaña se guarda en `localStorage` (`df_mercado_tab`).
3. El backend lee la watchlist de `mercado_simbolos` y consulta:
   - **NYSE/NASDAQ** → Yahoo Finance Chart API (gratuita, sin key).
   - **BVL** → TradingView scanner público (`scanner.tradingview.com/peru/scan`, sin key; Yahoo Finance no actualiza BVL desde 2019).
4. Respuesta `{ mercado, fuente, actualizado_en, stale, simbolos[] }`; cada símbolo incluye último, apertura, máximo, mínimo, cambio, cambio %, volumen, `minimo_52s`, `maximo_52s`, hora y moneda.
   - **NYSE (Yahoo):** rango 52 semanas desde `meta.fiftyTwoWeekLow/High`.
   - **BVL (TradingView):** `price_52_week_low/high` (rango 52 sem.), `earnings_per_share_basic_ttm` (EPS TTM) y `market_cap_basic` (capitalización bursátil en PEN).
   - **Cambio y Cambio % (ambos mercados):** `cambio = ultimo − apertura`; `cambio_pct = (ultimo − apertura) / apertura × 100` (si `apertura <= 0` → 0). Ya no se usa el cierre anterior.
5. Caché en memoria del backend con TTL `MARKET_CACHE_TTL_SECONDS` (default `300` s); si el proveedor falla se devuelve la última caché con `stale: true`.
6. El front refresca automáticamente cada `VITE_MARKET_REFRESH_MS` (default `300000` ms = 5 min) **solo si el mercado está abierto y la pestaña visible**; el botón **Actualizar** sigue disponible manualmente siempre.
7. “Agregar símbolo” (`POST /api/mercado/simbolos`) valida el ticker contra el proveedor y lo incorpora a la watchlist (`409` si duplicado).
8. **Horario de mercado**: lunes a viernes `09:00–16:00` hora Perú (`America/Lima`) para NYSE y BVL (sin contemplar feriados). El backend devuelve `sesion: { abierto, horario, zona }`; fuera de horario el front muestra “Mercado cerrado” y pausa el auto-refresh.
9. **Cambio vs apertura:** ambas columnas (`Cambio`, `Cambio %`) se calculan contra el precio de apertura de la sesión (tooltip en la cabecera). En BVL, si una acción ilíquida tiene `open = close`, el cambio intradía es 0%.
10. **Favoritos (por usuario)**: `GET /api/mercado` agrega `simbolo_id` y `favorito` a cada fila. En la tabla, la estrella dentro de la celda Nombre marca/desmarca el favorito (`POST /api/mercado/favoritos`, `DELETE /api/mercado/favoritos/:simboloId`). El botón estrella on/off junto a **Agregar** filtra la tabla del mercado activo para mostrar solo favoritos (estado persistido en `localStorage` `df_mercado_fav`).

### 6.9 Valoración intrínseca (fair value)
1. **Reglas:** 12 modelos fijos (P/E, P/S, P/B, EV/EBITDA, EV/EBIT, EV/Revenue; 5Y/10Y DCF Revenue Exit, 5Y/10Y DCF Growth Exit, 5Y/10Y DCF EBITDA Exit). **EPV y DDM Stable Growth se excluyen siempre**. No existen escenarios normalizados ni híbridos: todo se calcula con **TTM literal**.
2. **Fair value = promedio aritmético de los modelos con datos**. Rango = mínimo–máximo; mediana solo informativa. Un modelo sin insumos válidos (o con resultado no positivo) se marca `incluido: false` con motivo y no entra al promedio, rango ni conteo. Si ningún modelo aplica, el fair value es `null` y la UI muestra `—`.
3. **Insumos:** TTM desde Yahoo Finance (`yahoo-finance2`): ingresos, EBITDA (`EBIT + D&A`), EBIT, utilidad neta, EPS, `FCF = OCF − capex`, caja e inversiones, deuda total, patrimonio, acciones en circulación, moneda y sector/industria. Si `moneda_financiera != moneda` de cotización, se excluyen los 12 modelos para no mezclar unidades. BVL no tiene fundamentales en esta fase.
4. **Supuestos:** benchmarks por símbolo/industria/sector/global en `valoracion_benchmarks` (WACC, crecimiento, crecimiento terminal, múltiplos comparables y de salida), con fuente y fecha; valores iniciales editables en `config/valoracion.js`. Márgenes FCF/EBITDA se derivan del TTM. Overrides por usuario/símbolo en `valoracion_supuestos`.
5. **Persistencia:** `fundamentales_snapshots` + `fundamentales_periodos` guardan el dato normalizado, `raw` y fechas; `valoraciones` guarda cada cálculo completo (`modelos`, promedio, rango, supuestos y `snapshot_id`). Son snapshots **append-only**: si el hash cambia se inserta una nueva versión y la anterior deja de ser vigente, sin sobrescribir. Las reexpresiones/correcciones se registran con `tipo` y `reemplaza_id`. La API de lectura solo consulta PostgreSQL.
6. **Actualización:** `npm run db:seed:benchmarks`, `npm run db:sync:fundamentales`, `npm run db:recalcular:valoraciones` y `npm run db:sync:valoraciones`; `POST /api/valoracion/sync` (con `x-sync-secret`) para cron/Vercel. Agregar un símbolo NYSE desde Mercado sincroniza y valora ese símbolo.
7. **UI Mercado:** la columna **Fair value** (al final, antes de **Upside**) muestra el valor, una barra continua con punto en la posición relativa dentro del rango y etiquetas de mínimo/máximo. **Upside** = `(fair_value / precio_actual − 1) × 100`. Un icono `Info` (o clic en el valor) abre `ValoracionDetalleModal` con: resumen, 12 modelos (incluidos/no incluidos + motivo), fundamentales TTM, fuente/fecha de corte y formulario de supuestos con **Guardar y recalcular** / **Restaurar base**. Los overrides generan una valoración del usuario; la base global no se altera. La tabla de Mercado usa ancho completo de ventana (`content-wide`) y columnas compactas para mostrar todas las columnas en escritorio.
8. **Verificación:** `npm run check:valoracion` valida fórmulas y exclusiones con fixtures (MU TTM literal $1,295.22; NVDA TTM literal $201.59; CRM alineado $308.40); `node scripts/smoke.mjs` valida los endpoints.
9. **Perspectivas de analistas (solo NYSE)**: referencia separada que **no** modifica el Fair value de 12 modelos. Se obtiene de Yahoo Finance (`financialData` + `recommendationTrend`): `objetivo_medio`, `objetivo_bajo`, `objetivo_alto`, `objetivo_mediana`, `numero_analistas`, `recomendacion` (`recommendationKey`), `recomendacion_media` y conteo `strongBuy/buy/hold/sell/strongSell`. Se expone como `analista` en `GET /api/valoracion` y en el detalle; la UI muestra la columna **Objetivo analistas** en Mercado (solo NYSE) y la sección “Perspectivas de analistas (Referencia · Yahoo Finance)” en `ValoracionDetalleModal` (objetivo medio, rango, precio actual, potencial vs objetivo, nº analistas, recomendación y conteo). En BVL no se muestra. Requiere `npm run db:sync:fundamentales` para poblar snapshots.

### 6.10 Movimientos de portafolio (acciones, efectivo, dividendos)
1. Al abrir un portafolio (`#/portafolios/:id`), `PortafolioDetalleView` consume `GET /api/portafolios/:id` y `GET /api/activos`.
2. Se muestran KPIs (efectivo USD/PEN, valor en acciones, P&L), tabs **Posiciones / Movimientos / Dividendos** y botón **Agregar movimiento** con menú: **Acciones**, **Efectivo**, **Dividendo** e **Intercambio** (deshabilitado, “Próximamente”).
3. **Acción** (`POST /api/portafolios/:id/transacciones`): Compra/Venta con fecha, cantidad, precio; permite crear un activo nuevo inline (`POST /api/activos`). La comisión (`%` compra/venta), el costo fijo de operación y el impuesto (`%` sobre `cantidad × precio`) se calculan con la fila de moneda de la plantilla vigente del broker a la fecha y se guardan como snapshot (`plantilla_id`, `comision`, `costo_operacion`, `impuesto`). La compra valida y descuenta el efectivo disponible en la moneda del activo (opción **Nuevo fondo** registra un depósito previo en la misma transacción SQL, con el `costo_deposito` de esa moneda); la venta valida posición suficiente y abona el efectivo neto.
4. **Efectivo** (`POST /api/portafolios/:id/efectivo`): Depositar/Retirar en PEN o USD; el costo fijo (`costo_deposito`/`costo_retiro`) se toma de la fila de la moneda correspondiente en la plantilla vigente a la fecha. Depósito acredita `monto − costo`; retiro debita `monto + costo` y valida saldo disponible.
5. **Dividendo** (`POST /api/portafolios/:id/dividendos`): **Acciones liberadas** (suma cantidad al activo, costo 0) o **Efectivo PEN/USD** (suma al saldo de efectivo).
6. **Saldo de efectivo** (derivado por moneda):
   `saldo = Σ depósitos(monto − costo) − Σ retiros(monto + costo) − Σ compras(cantidad×precio + comisión) + Σ ventas(cantidad×precio − comisión) + Σ dividendos efectivo(monto)`.
7. `scripts/backfill_efectivo.js` (`npm run db:backfill:efectivo`) es idempotente: crea un depósito inicial de 10,000 (o el total de compras si es mayor) en portafolios sin movimientos de efectivo.

### 6.11 Plantillas de brokers (versiones por vigencia)
1. El módulo **Plantillas** (`#/plantillas`) gestiona brokers y sus versiones. Cada versión define `vigente_desde` y una configuración por moneda (`PEN`/`USD`) con `%` comisión compra, `%` comisión venta, costo fijo de operación, `%` impuesto, costo fijo de depósito y costo fijo de retiro.
2. Al crear una versión para un broker existente se asigna `version = max + 1` y nombre sugerido `"{Broker} vN"` (ej. `Trii v1`, `Trii v2`); no se permite duplicar `vigente_desde` por broker (`409`). Las plantillas no se editan ni eliminan para preservar historial. Una plantilla debe tener al menos una moneda configurada.
3. Cada portafolio tiene `broker_id` obligatorio y el broker debe tener al menos una plantilla con costos configurados (validado en `POST`/`PATCH` y filtrado en los modales de creación/edición); editable en la cabecera del detalle mediante `PATCH /api/portafolios/:id`. Los portafolios previos sin broker muestran un selector para asignar uno elegible.
4. Resolución: para un movimiento con fecha `F` y moneda `M`, se usa la plantilla del broker con `vigente_desde <= F` más reciente y su fila `plantilla_monedas` de moneda `M`. Si no existe versión o la versión no configura esa moneda, la operación se rechaza (`400`). Los movimientos guardan `plantilla_id`, `comision`, `costo_operacion`/`costo` e `impuesto` como snapshot.
5. Estados mostrados en la vista: **Vigente** (última con `vigente_desde <= hoy`), **Programada** (fecha futura) e **Histórica** (anteriores).
6. El detalle de portafolio se muestra dentro de un **carrusel** de portafolios (tabs con nombre y broker, flechas de desplazamiento horizontal y botón `+` con modal de creación: nombre, descripción y broker). El carrusel solo lista los portafolios que tienen acciones en la moneda seleccionada (`monedas` devuelto por `GET /api/portafolios`).
7. **Editar / eliminar portafolio**: botones en la cabecera del detalle; el modal de edición permite cambiar nombre, descripción y broker/plantilla (`PATCH /api/portafolios/:id`); eliminar pide confirmación y borra el portafolio con sus movimientos en cascada (`DELETE /api/portafolios/:id`, `204`).
8. **Selector PEN / USD** en la vista de portafolios: filtra el carrusel por portafolios con acciones en la moneda elegida y pasa la moneda al detalle, que cambia los KPIs (efectivo, valor en acciones, costo, P&L) y filtra posiciones, movimientos y dividendos por la moneda elegida (`totales_por_moneda` devuelto por el detalle).
9. El seed ya **no crea** el portafolio “Mi portafolio global” (se eliminó de la base y de `setup_db.js`).

---

## 7. Funcionalidad por pantalla

| Vista | Hash | Funciones | Estado |
|---|---|---|---|
| Login | `#/login` | Email/contraseña, ingreso, enlace a registro, toggle de tema. | ✅ |
| Registro | `#/registro` | Nombre, email, contraseña, creación de cuenta, toggle de tema. | ✅ |
| Dashboard | `#/dashboard` | Rendimiento por moneda y broker, evolución con periodos, TWR + modal explicativo, resumen por moneda y broker. | ✅ |
| Portafolios / carrusel | `#/portafolios` | Carrusel horizontal de portafolios (tabs con broker, flechas, botón `+` con modal de creación con broker), abre detalle del seleccionado. | ✅ |
| Detalle de portafolio | `#/portafolios/:id` | Broker asignado/selector, selector PEN/USD, editar/eliminar portafolio, KPIs por moneda, tabs Posiciones/Movimientos/Dividendos, modales Acciones, Efectivo, Dividendo. | ✅ |
| Plantillas | `#/plantillas` | Brokers y versiones con vigencia: por moneda `%` compra/venta, costo operación, `%` impuesto, costo depósito/retiro, estados Vigente/Programada/Histórica; alta de nueva plantilla o nueva versión. | ✅ |
| Noticias | `#/noticias` | Búsqueda, filtro por categoría, filtro “Mis activos” y cards desde BD con noticias de RSS externos (Yahoo Finance, CNBC, MarketWatch, etc.). | ✅ |
| Calendar | `#/calendar` | Calendario mensual de eventos con navegación por mes, filtros tipo/“Mis activos”, detalle del día y estados de sincronización. | ✅ |
| Conocimiento | `#/conocimiento` | Tarjetas de temas de inversión y valoración; biblioteca en preparación. | ✅ |
| Declarito IA | `#/declarito-ia` | Landing del asistente financiero con IA; estado “Próximamente”. | ✅ |
| Mercado | `#/mercado` | Pestañas NYSE/BVL, tabla a ancho completo. NYSE: Nombre con estrella de favorito, Último, Apertura, Máx, Mín, Cambio y Cambio % (vs apertura), Volumen, Rango 52 sem., Fair value, **Objetivo analistas**, Upside. BVL: columnas base + Rango 52 sem. (mín–máx), EPS (TTM) y Capitalización bursátil (sin objetivo de analistas). Agregar símbolo + botón estrella on/off para ver solo favoritos, auto-refresh 5 min, actualización con fecha y hora. | ✅ |

| Perfil | `#/perfil` | Nombre, email, rol, cerrar sesión. | ✅ |
| Shell / Layout | — | Sidebar plegable, bottom-nav móvil, topbar con toggle de tema. | ✅ |

Rutas protegidas: `dashboard`, `portafolios`, `noticias`, `mercado`, `plantillas`, `perfil`. Si no hay sesión, redirige a `#/login`. Si hay sesión y se visita `login`/`registro`, redirige a `#/dashboard`. El antiguo módulo global `Movimientos` (`#/transacciones`) fue retirado del menú y rutas; el tab Movimientos se mantiene dentro del detalle de portafolio.

---

## 8. Detalle técnico — Frontend

### 8.1 Estructura
```
client/
├─ index.html
├─ vite.config.js            # host:true, port 5180, strictPort
├─ .env.example              # VITE_API_URL
└─ src/
   ├─ main.jsx               # ThemeProvider > AuthProvider > App
   ├─ App.jsx                # hash router + lazy views + Suspense
   ├─ index.css              # temas claro/oscuro, mobile-first
   ├─ context/
   │  ├─ AuthContext.jsx
   │  └─ ThemeContext.jsx
   ├─ services/api.js        # fetch + tokens + auto-refresh
   ├─ components/
   │  ├─ Layout.jsx
   │  ├─ Modal.jsx
   │  ├─ SortableTh.jsx
   │  ├─ InfoTooltip.jsx
   │  ├─ FairValueCell.jsx
   │  ├─ ValoracionDetalleModal.jsx
   │  ├─ PortafoliosCarousel.jsx
   │  ├─ ThemeToggle.jsx
   │  └─ portfolio/
   │     ├─ AccionModal.jsx
   │     ├─ EfectivoModal.jsx
   │     ├─ DividendoModal.jsx
   │     └─ NuevoPortafolioModal.jsx
   ├─ utils/
   │  ├─ format.js           # money, number, todayIso
   │  └─ plantillas.js       # resolverPlantilla(plantillas, fecha)
   └─ views/
      ├─ LoginView.jsx
      ├─ RegistroView.jsx
      ├─ DashboardView.jsx
      ├─ PortafoliosView.jsx
      ├─ PortafolioDetalleView.jsx
      ├─ NoticiasView.jsx
      ├─ MercadoView.jsx
      ├─ PlantillasView.jsx
      └─ PerfilView.jsx
```

### 8.2 Routing
- **Hash routing** propio (`useHashRoute` lee `window.location.hash`). No requiere rewrite SPA en Vercel.
- Vistas protegidas cargadas con `React.lazy` + `Suspense` (Recharts queda en un chunk separado).

### 8.3 Contextos
- **`AuthContext`**: `{ user, loading, login, register, logout, reload }`. Persiste sesión vía tokens y `/auth/me`.
- **`ThemeContext`**: `{ theme, setTheme, toggle }`. Tema inicial `light`; aplica `document.documentElement.dataset.theme` y guarda `df_theme`.

### 8.4 Cliente HTTP (`services/api.js`)
- `API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api'`.
- Almacenamiento: `localStorage` (`df_access`, `df_refresh`).
- `request(path, options)`: agrega `Authorization: Bearer`, y ante `401` ejecuta `refresh()` (una vez) y reintenta.
- APIs expuestas: `authApi`, `dashboardApi`, `portafoliosApi`, `plantillasApi`, `activosApi`, `noticiasApi`, `eventosApi`, `mercadoApi` y `valoracionApi` (`resumen`, `detalle`, `guardarSupuestos`, `restaurarSupuestos`).

### 8.5 Layout responsive
- **Móvil (<768px):** topbar (marca + toggle tema), contenido, **bottom-nav** fija con 4 accesos (Inicio, Portafolios, Movimientos, Perfil).
- **Escritorio (≥768px):** **sidebar** 250px con marca `DevFinanzas`, flecha de plegado, navegación y Salir; topbar con toggle de tema.
- **Colapsado:** sidebar 72px; se oculta texto; se muestra logo `DF` (texto normal, `F` en color primario) y la flecha `›`; ítems solo con ícono y `title`.
- Safe areas: `100dvh`, `env(safe-area-inset-bottom)` en bottom-nav.

### 8.6 Temas (CSS variables)
- Claro (por defecto): fondo `#f6f8fc`, superficies `#ffffff`, texto `#0f172a`, primario `#2563eb`.
- Oscuro (`:root[data-theme='dark']`): grafito `#0e1013`, superficies `#16191e`, texto `#e9ebee`, primario `#8ab4ff`.
- Breakpoint principal: `@media (min-width: 768px)`.

### 8.7 Gráficos (Recharts)
- `PieChart` (distribución por activo) y `BarChart` (Local vs Extranjero), ambos con `ResponsiveContainer`.
- El chunk de `DashboardView` (con Recharts) se carga de forma diferida.

### 8.8 Build (referencia)
- `index` principal ≈ 235 KB (≈ 74 KB gzip).
- `DashboardView` (Recharts) ≈ 411 KB (≈ 107 KB gzip).
- CSS ≈ 7 KB (≈ 2 KB gzip); vistas secundarias < 2 KB c/u.

---

## 9. Detalle técnico — Backend

### 9.1 Estructura
```
server/
├─ server.js                 # app Express, CORS, rutas, 404/error, listen condicional
├─ config/db.js              # Pool pg + ssl + PG_POOL_MAX
├─ middleware/auth.js        # verify JWT Bearer
├─ routes/
│  ├─ auth.routes.js
│  ├─ portafolios.routes.js
│  ├─ dashboard.routes.js
│  ├─ noticias.routes.js
│  ├─ eventos.routes.js       # GET calendario de eventos + POST /sync protegido
│  ├─ mercado.routes.js
│  ├─ valoracion.routes.js   # resumen, detalle, supuestos y sync de valoraciones
│  ├─ activos.routes.js      # GET/POST catálogo de activos
│  └─ plantillas.routes.js   # brokers + versiones de plantillas
├─ config/valoracion.js       # defaults y benchmarks iniciales editables
├─ services/
│  ├─ mercado.service.js     # Yahoo Finance (NYSE) + TradingView scanner (BVL) + caché
│  ├─ eventosScrapers.js     # adaptadores Alpha Vantage, Yahoo, SEC EDGAR y SMV
│  ├─ eventos.service.js     # sync full/incremental, upsert, estado y logs
│  ├─ eventosScheduler.js    # cron interno lun-vie 10/13/17 America/Lima
│  ├─ plantillas.service.js  # resolverPlantilla(broker, fecha, moneda) + mapeo
│  ├─ valoracionModelos.js   # motor puro de 12 modelos TTM
│  ├─ fundamentos.service.js # Yahoo Finance -> normalizacion y snapshots
│  └─ valoracion.service.js  # benchmarks, supuestos, snapshots y lectura DB
├─ db/migrate.js             # runner SQL + schema_migrations
├─ migrations/001_init.sql   # DDL base
├─ migrations/002_noticias.sql # DDL noticias + índices
├─ migrations/003_movimientos.sql # movimientos_efectivo + columnas de dividendo
├─ migrations/004_mercado_simbolos.sql # DDL watchlist de mercado
├─ migrations/005_plantillas.sql # brokers, plantillas, columnas broker_id/plantilla_id/costo
├─ migrations/006_plantilla_monedas.sql # tarifas de plantillas por moneda
├─ migrations/007_eventos.sql # eventos, estado y logs de sincronizacion
├─ migrations/008_valoracion.sql # snapshots, benchmarks, supuestos y valoraciones
├─ scripts/setup_db.js       # migrate + seed demo
├─ scripts/seed_noticias.js  # migrate + seed de noticias (idempotente)
├─ scripts/seed_eventos.js   # seed de respaldo para el calendario
├─ scripts/seed_benchmarks.js # benchmarks iniciales de valoracion
├─ scripts/sync_valoraciones.js # Yahoo Finance -> snapshots + recalculo de valoraciones
├─ scripts/recalcular_valoraciones.js # recalcula desde snapshots
├─ scripts/check_valoracion.js # asserts de formulas y exclusiones
├─ scripts/sync_eventos.js   # sincroniza eventos (full/incremental, dry-run)
├─ scripts/seed_mercado.js   # migrate + seed watchlist NYSE/BVL
├─ scripts/backfill_efectivo.js # depósito inicial en portafolios sin efectivo
├─ scripts/smoke.mjs         # smoke test manual
└─ .env.example
```

### 9.2 `server.js`
- Carga `dotenv`, `express.json({ limit: '1mb' })`.
- **CORS**: función que permite orígenes en `CORS_ORIGINS` (lista separada por comas) y, si `ALLOW_VERCEL_PREVIEWS=true`, cualquier `https://<subdominio>.vercel.app`. Origen no permitido → `callback(null, false)`.
- Rutas montadas: `/api/auth`, `/api/portafolios`, `/api/activos`, `/api/plantillas`, `/api/dashboard`, `/api/noticias`, `/api/eventos`, `/api/mercado`, `/api/valoracion`; `GET /` informativo; `GET /api/health`.
- 404 JSON y middleware de error global.
- `app.listen` solo si `NODE_ENV !== 'test' && !process.env.VERCEL`.
- `module.exports = app` (detectado por Vercel como Express).

### 9.3 Autenticación
- `signTokens(user)`: access JWT con `{ sub, email, nombre, rol }` firmado con `JWT_SECRET` (TTL `ACCESS_TOKEN_TTL`); refresh JWT con `{ sub, type: 'refresh' }` firmado con `JWT_REFRESH_SECRET` (TTL `REFRESH_TOKEN_TTL`).
- `publicUser`: `{ id, nombre, email, rol, activo }`.
- `authenticate`: valida `Bearer`, adjunta `req.user`.
- Refresh: acepta `refreshToken` en body o header `x-refresh-token`; valida firma/`type`, busca usuario activo y emite nuevos tokens.

### 9.4 Consulta del dashboard (CTE)
```sql
WITH pfs AS (
  SELECT id FROM portafolios WHERE usuario_id = $1
),
latest AS (
  SELECT DISTINCT ON (activo_id) activo_id, precio_cierre
  FROM precios ORDER BY activo_id, fecha DESC
),
pos AS (
  SELECT t.activo_id,
    SUM(CASE WHEN t.tipo='compra' THEN t.cantidad
             WHEN t.tipo='venta'  THEN -t.cantidad
             ELSE 0 END) AS cantidad,
    SUM(CASE WHEN t.tipo='compra' THEN (t.cantidad*t.precio_unitario + t.comision)
             WHEN t.tipo='venta'  THEN -(t.cantidad*t.precio_unitario - t.comision)
             ELSE 0 END) AS costo
  FROM transacciones t
  JOIN pfs ON pfs.id = t.portafolio_id
  GROUP BY t.activo_id
)
SELECT a.simbolo, a.nombre, a.tipo, a.mercado, a.moneda,
       pos.cantidad::float8 AS cantidad,
       pos.costo::float8 AS costo,
       COALESCE(l.precio_cierre, 0)::float8 AS precio_actual,
       (pos.cantidad * COALESCE(l.precio_cierre, 0))::float8 AS valor_actual
FROM pos
JOIN activos a ON a.id = pos.activo_id
LEFT JOIN latest l ON l.activo_id = pos.activo_id
ORDER BY valor_actual DESC;
```
Los totales y el porcentaje se calculan en JS; se filtran posiciones con `cantidad > 0`.

### 9.5 Migraciones y seed
- `db/migrate.js`: crea `schema_migrations`, lee `migrations/*.sql` ordenados, aplica pendientes en transacción y registra versión. Exporta `runMigrations` y funciona como CLI (`npm run db:migrate`).
- `scripts/setup_db.js` (`npm run db:setup`): ejecuta migraciones y luego seed **idempotente**:
  - Usuario demo (`demo@finanzas.local`, nombre `Inversor`, rol `inversor`).
  - Activos: `AAPL`, `MSFT`, `SPY`, `ALICORC1` (todos USD).
  - 12 precios de ejemplo. Ya no crea portafolios ni transacciones por defecto.
- `scripts/seed_noticias.js` (`npm run db:seed:noticias`): ejecuta migraciones e inserta 9 noticias de ejemplo (SCOTIAC1, INVCENC1, INRETCI, BAP, AAPL, MSFT, ALICORC1 y dos de economía) evitando duplicados por título.
- `scripts/seed_mercado.js` (`npm run db:seed:mercado`): ejecuta migraciones e inserta 22 símbolos de watchlist (12 NYSE + 10 BVL) con `ON CONFLICT DO NOTHING`.
- `scripts/seed_carteras.js` (`npm run db:seed:carteras`): idempotente; carga activos PEN (`CREDITC1`, `BUENAVC1`, `FERREYC1`, `SCOTIAC1`), `NVDA` USD y sus precios, y registra compras iniciales con fondeo automático en los portafolios demo `BVL` (PEN) y `NYSE` (USD).
- `scripts/sync_precios.js` (`npm run db:sync:precios`): consulta las cotizaciones actuales de los activos del catálogo (Yahoo Finance para NYSE/NASDAQ y TradingView para BVL) y actualiza `precios` con la fecha del día.
- `scripts/sync_eventos.js` (`npm run db:sync:eventos`): sincroniza `eventos` desde Alpha Vantage, Yahoo Finance, SEC EDGAR, SMV y BVL; `--modo=full|incremental|auto`, `--desde`, `--hasta`, `--simbolos`, `--fuentes`, `--dry-run`. `auto` hace full si no hay estado y luego solo incremental (cursor por fuente). Agregar un símbolo a Mercado ejecuta un sync full solo para ese símbolo.
- `scripts/seed_eventos.js` (`npm run db:seed:eventos`): inserta eventos de respaldo de los 4 tipos si aun no existen eventos en el rango inicial; `--force` permite forzar upsert.
- `scripts/sync_noticias.js` (`npm run db:sync:noticias`): sincroniza noticias desde RSS de Yahoo Finance (por símbolo), CNBC, MarketWatch, WSJ Markets, Investing.com, Nasdaq y The Motley Fool; `--limite`, `--simbolos`; deduplica por URL normalizada. `POST /api/noticias/sync` permite ejecución externa con `NOTICIAS_SYNC_SECRET`.
- `scripts/seed_benchmarks.js` (`npm run db:seed:benchmarks`): idempotente; inserta/versiona los benchmarks iniciales de valoración desde `config/valoracion.js` (global, sectores, industrias y símbolos de referencia).
- `scripts/sync_valoraciones.js` (`npm run db:sync:valoraciones` / `db:sync:fundamentales`): consulta Yahoo Finance (`yahoo-finance2`) para símbolos de `mercado_simbolos` NYSE, normaliza TTM + períodos y crea snapshots inmutables; luego recalcula valoraciones base y de usuarios con overrides. Flags `--mercado`, `--simbolos`, `--fecha-corte`, `--solo-fundamentales`.
- `scripts/recalcular_valoraciones.js` (`npm run db:recalcular:valoraciones`): recalcula desde los últimos snapshots vigentes sin llamar a Yahoo.
- `scripts/check_valoracion.js` (`npm run check:valoracion`): asserts de fórmulas con fixtures (MU, NVDA, CRM) y exclusiones por datos faltantes/moneda.
- Scheduler: `services/eventosScheduler.js` corre en el proceso Express (fuera de Vercel) lunes-viernes a las 10:00, 13:00 y 17:00 `America/Lima` si `EVENT_SYNC_SCHEDULER` no es `false`. En serverless usar cron externo contra `POST /api/eventos/sync` con `x-sync-secret`.
- `scripts/backfill_efectivo.js` (`npm run db:backfill:efectivo`): inserta depósito inicial en portafolios sin movimientos de efectivo (idempotente).
- La contraseña del usuario demo está en `docs/USUARIOS_CREDENCIALES.md` (no versionado).

### 9.6 Pool de conexiones
- `pg.Pool` con `DATABASE_URL`, `ssl` si `DATABASE_SSL=true`, `max = PG_POOL_MAX` (default 10), `idleTimeoutMillis=30000`, `connectionTimeoutMillis=5000`.

---

## 10. Modelo de datos

```mermaid
erDiagram
  USUARIOS ||--o{ PORTAFOLIOS : posee
  PORTAFOLIOS ||--o{ TRANSACCIONES : registra
  ACTIVOS ||--o{ TRANSACCIONES : referencia
  ACTIVOS ||--o{ PRECIOS : cotiza

  USUARIOS {
    uuid id PK
    text nombre
    text email UK
    text password_hash
    text rol
    bool activo
    timestamptz created_at
  }
  PORTAFOLIOS {
    uuid id PK
    uuid usuario_id FK
    text nombre
    text descripcion
    char moneda_base
    timestamptz created_at
  }
  ACTIVOS {
    uuid id PK
    text simbolo UK
    text nombre
    text tipo
    text mercado
    text bolsa
    char moneda
    timestamptz created_at
  }
  TRANSACCIONES {
    uuid id PK
    uuid portafolio_id FK
    uuid activo_id FK
    text tipo
    text dividendo_tipo
    date fecha
    numeric cantidad
    numeric precio_unitario
    numeric comision
    char moneda
    numeric tipo_cambio
    numeric monto
    text notas
    timestamptz created_at
  }
  MOVIMIENTOS_EFECTIVO {
    uuid id PK
    uuid portafolio_id FK
    text tipo
    char moneda
    numeric monto
    date fecha
    text notas
    timestamptz created_at
  }
  PRECIOS {
    uuid activo_id PK,FK
    date fecha PK
    numeric precio_cierre
    char moneda
  }
  NOTICIAS {
    uuid id PK
    text titulo
    text resumen
    text fuente
    text url
    date fecha_publicacion
    text categoria
    text simbolo
    timestamptz created_at
  }
  MERCADO_SIMBOLOS {
    uuid id PK
    text mercado
    text simbolo
    text nombre
    char moneda
    int orden
    timestamptz created_at
  }
  BROKERS {
    uuid id PK
    text nombre UK
    timestamptz created_at
  }
  PLANTILLAS {
    uuid id PK
    uuid broker_id FK
    text nombre
    int version
    date vigente_desde
    timestamptz created_at
  }
  PLANTILLA_MONEDAS {
    uuid id PK
    uuid plantilla_id FK
    char moneda
    numeric comision_compra_pct
    numeric comision_venta_pct
    numeric costo_operacion
    numeric impuesto_pct
    numeric costo_deposito
    numeric costo_retiro
  }
  BROKERS ||--o{ PLANTILLAS : versiona
  PLANTILLAS ||--o{ PLANTILLA_MONEDAS : configura
  BROKERS ||--o{ PORTAFOLIOS : usa
  PLANTILLAS ||--o{ TRANSACCIONES : aplica
  PLANTILLAS ||--o{ MOVIMIENTOS_EFECTIVO : aplica
```

### Columnas y restricciones
- **usuarios**: `id uuid PK DEFAULT gen_random_uuid()`, `email text UNIQUE`, `rol CHECK ('admin','inversor')`, `activo bool DEFAULT true`.
- **portafolios**: `usuario_id FK → usuarios ON DELETE CASCADE`, `moneda_base char(3) DEFAULT 'USD'`.
- **activos**: `simbolo UNIQUE`, `tipo CHECK (accion|etf|bono|cripto|fondo)`, `mercado CHECK (local|extranjero)`.
- **transacciones**: `portafolio_id FK → portafolios ON DELETE CASCADE`, `activo_id FK → activos`, `tipo CHECK (compra|venta|dividendo)`, `cantidad/precio_unitario numeric(18,6)`, `comision numeric(18,4)`, `costo_operacion numeric(18,4)`, `impuesto numeric(18,4)`, `tipo_cambio numeric(18,6) DEFAULT 1`; migración `003` agrega `dividendo_tipo CHECK (acciones|efectivo)` y `monto numeric(18,4) DEFAULT 0` (dividendo en efectivo); migración `006` agrega `costo_operacion` e `impuesto` (`>= 0`).
- **movimientos_efectivo** (migración `003_movimientos.sql`): `portafolio_id FK ON DELETE CASCADE`, `tipo CHECK (deposito|retiro)`, `moneda CHECK (PEN|USD)`, `monto numeric(18,4) CHECK (> 0)`, `fecha`, `notas`. Migración `005` agrega `costo numeric(18,4) DEFAULT 0 CHECK (>= 0)` y `plantilla_id`.
- **brokers** (migración `005_plantillas.sql`): `nombre UNIQUE`.
- **plantillas** (migraciones `005_plantillas.sql` y `006_plantilla_monedas.sql`): `broker_id FK ON DELETE CASCADE`, `version`, `vigente_desde`, `UNIQUE (broker_id, version)`, `UNIQUE (broker_id, vigente_desde)`. La configuración por moneda vive en **plantilla_monedas**: `plantilla_id FK ON DELETE CASCADE`, `moneda CHECK (PEN|USD)`, `comision_compra_pct`/`comision_venta_pct`/`impuesto_pct` (`>= 0`), `costo_operacion`/`costo_deposito`/`costo_retiro` (`>= 0`), `UNIQUE (plantilla_id, moneda)`. `portafolios.broker_id` FK `ON DELETE SET NULL`; `transacciones.plantilla_id` y `movimientos_efectivo.plantilla_id` FK `ON DELETE SET NULL`.
- **precios**: `PK (activo_id, fecha)`, `activo_id FK ON DELETE CASCADE`, `precio_cierre numeric(18,6)`.
- **noticias** (migración `002_noticias.sql`): catálogo global; `categoria CHECK (Empresas|Economía|Mercados|Política|Tecnología)`, `simbolo text` opcional (ticker mostrado en el badge y usado por el filtro “Mis activos”), `fecha_publicacion date DEFAULT CURRENT_DATE`.
- **eventos** (migración `007_eventos.sql`): calendario global normalizado; `tipo CHECK (resultados|dividendos|juntas|otros)`, `fecha date`, `simbolo`, `mercado CHECK (nyse|bvl)`, `estimado bool`, `fuente`, `fuente_id`, `fuente_url`, `UNIQUE (fuente, fuente_id)`. Tablas auxiliares `eventos_sync_estado` (cursor y último éxito por fuente) y `eventos_sync_log` (resumen de cada corrida).
- **mercado_simbolos** (migración `004_mercado_simbolos.sql`): watchlist global; `mercado CHECK (nyse|bvl)`, `UNIQUE (mercado, simbolo)`, `orden int DEFAULT 100`.
- **mercado_favoritos** (migración `009_mercado_favoritos.sql`): favoritos por usuario; `PK (usuario_id, simbolo_id)`, `usuario_id FK ON DELETE CASCADE`, `simbolo_id FK → mercado_simbolos ON DELETE CASCADE`, `created_at`.
- **fundamentales_snapshots** (migración `008_valoracion.sql`): snapshots inmutables por `mercado + simbolo`; `fecha_corte`, `periodo_fin`, `moneda`, `fuente`, `fuente_fecha`, `datos jsonb`, `raw jsonb`, `hash`, `tipo CHECK (original|actualizacion|correccion_proveedor|reexpresion|nueva_estimacion)`, `reemplaza_id FK`, `vigente`; índice único parcial garantiza un solo vigente por símbolo.
- **fundamentales_periodos**: `snapshot_id FK ON DELETE CASCADE`, `tipo CHECK (ttm|anual|trimestral)`, `fecha_inicio`, `fecha_fin`, `datos jsonb`.
- **valoracion_benchmarks**: `mercado`, `simbolo`, `industria`, `sector` (nulos para scopes más generales), `metrica`, `valor`, `fuente`, `fecha_dato`, `vigente`; resolución por prioridad símbolo > industria > sector > global.
- **valoracion_supuestos**: `usuario_id FK ON DELETE CASCADE`, `mercado`, `simbolo`, `overrides jsonb`, `updated_at`, `UNIQUE (usuario_id, mercado, simbolo)`.
- **valoraciones**: `usuario_id` nullable (null = base global), `snapshot_id FK`, `fecha_corte`, `periodo_fin`, `precio`, `moneda`, `modelos jsonb`, `promedio/minimo/maximo/mediana`, `modelos_incluidos/modelos_total`, `supuestos jsonb`, `supuestos_hash`, `metodologia_version`, `vigente`, `reemplaza_id FK`; índices únicos parciales de versión vigente por símbolo (base y por usuario).
- **valoracion_sync_log**: `tipo CHECK (fundamentales|valoraciones|benchmarks)`, `mercado`, contadores, `errores jsonb`, `detalle jsonb`.
- **schema_migrations**: `version text PK`, `applied_at timestamptz`.

### Índices
`idx_portafolios_usuario`, `idx_transacciones_portafolio`, `idx_transacciones_portafolio_fecha`, `idx_transacciones_activo`, `idx_precios_activo_fecha`, `idx_noticias_fecha`, `idx_noticias_categoria`, `idx_noticias_simbolo`, `idx_mercado_simbolos_mercado`, `idx_mercado_favoritos_usuario`, `idx_efectivo_portafolio_fecha`, `idx_plantillas_broker_vigencia`, `idx_plantilla_monedas_plantilla`, `idx_eventos_fecha`, `idx_eventos_tipo`, `idx_eventos_simbolo`, `idx_fundamentales_snapshots_simbolo`, `idx_fundamentales_snapshots_hash`, `uq_fundamentales_snapshots_vigente`, `idx_fundamentales_periodos_snapshot`, `idx_valoracion_benchmarks_scope`, `idx_valoraciones_simbolo`, `idx_valoraciones_usuario`, `uq_valoraciones_base_vigente`, `uq_valoraciones_usuario_vigente`.

---

## 11. Catálogo de endpoints

| Método | Ruta | Auth | Body | Respuesta | Códigos |
|---|---|---|---|---|---|
| GET | `/` | No | — | `{ name, docs }` | 200 |
| GET | `/api/health` | No | — | `{ status: 'ok', db: 'up' }` | 200 / 503 |
| POST | `/api/auth/register` | No | `{ nombre, email, password }` | `{ user, accessToken, refreshToken }` | 201 / 400 / 409 |
| POST | `/api/auth/login` | No | `{ email, password }` | `{ user, accessToken, refreshToken }` | 200 / 400 / 401 |
| POST | `/api/auth/refresh` | No | `{ refreshToken }` | `{ user, accessToken, refreshToken }` | 200 / 400 / 401 |
| GET | `/api/auth/me` | Bearer | — | `{ user }` | 200 / 401 / 404 |
| GET | `/api/portafolios` | Bearer | — | `{ portafolios: [{ ..., monedas }] }` | 200 / 401 |
| POST | `/api/portafolios` | Bearer | `{ nombre, descripcion?, moneda_base?, broker_id }` | `{ portafolio }` | 201 / 400 |
| PATCH | `/api/portafolios/:id` | Bearer | `{ nombre?, descripcion?, broker_id? }` | `{ portafolio }` | 200 / 400 / 401 / 404 |
| DELETE | `/api/portafolios/:id` | Bearer | — | — (204) | 204 / 401 / 404 |
| GET | `/api/portafolios/:id` | Bearer | — | `{ portafolio, broker, plantillas, saldos, posiciones, movimientos, dividendos, totales }` | 200 / 401 / 404 |
| POST | `/api/portafolios/:id/transacciones` | Bearer | `{ activo_id, tipo, fecha, cantidad, precio_unitario, usarEfectivo?, montoFondo? }` | `{ transaccion, saldos }` | 201 / 400 / 401 / 404 |
| POST | `/api/portafolios/:id/efectivo` | Bearer | `{ tipo, fecha, moneda, monto }` | `{ movimiento, saldos }` | 201 / 400 / 401 / 404 |
| POST | `/api/portafolios/:id/dividendos` | Bearer | `{ activo_id, dividendo_tipo, fecha, cantidad?, monto?, moneda?, notas? }` | `{ dividendo, saldos }` | 201 / 400 / 401 / 404 |
| GET | `/api/activos` | Bearer | — | `{ activos: [...] }` | 200 / 401 |
| POST | `/api/activos` | Bearer | `{ simbolo, nombre, tipo, mercado, bolsa?, moneda? }` | `{ activo }` | 201 / 400 / 409 |
| GET | `/api/plantillas` | Bearer | — | `{ brokers: [{ id, nombre, plantillas: [{ ..., monedas: [...] }] }] }` | 200 / 401 |
| POST | `/api/plantillas` | Bearer | `{ broker_id? \| broker_nombre?, nombre?, vigente_desde, monedas: [{ moneda, comision_compra_pct, comision_venta_pct, costo_operacion, impuesto_pct, costo_deposito, costo_retiro }] }` | `{ plantilla, broker }` | 201 / 400 / 409 |
| GET | `/api/dashboard` | Bearer | Query: `periodo?`, `moneda?` | `{ kpis, por_moneda, por_broker, distribucion, historial, resumen_periodo, periodo, moneda }` | 200 / 401 |
| GET | `/api/noticias` | Bearer | Query: `q?`, `categoria?`, `misActivos?`, `limit?`, `offset?` | `{ noticias, categorias, total }` | 200 / 401 |
| GET | `/api/eventos` | Bearer | Query: `mes?` (`YYYY-MM`), `tipo?`, `misActivos?` | `{ eventos, mes, tipos }` | 200 / 400 / 401 |
| POST | `/api/eventos/sync` | `x-sync-secret` | `{ modo? }` | `{ modo, desde, hasta, resultados }` | 200 / 401 / 503 |
| POST | `/api/noticias/sync` | `x-sync-secret` | `{ limite?, simbolos? }` | `{ feeds, insertados, existentes, duplicados, errores }` | 200 / 401 / 503 |
| GET | `/api/mercado` | Bearer | Query: `mercado=nyse\|bvl` | `{ mercado, fuente, actualizado_en, stale, simbolos }` | 200 / 400 / 401 / 502 |
| POST | `/api/mercado/simbolos` | Bearer | `{ mercado, simbolo }` | `{ simbolo, eventos_sync, valoracion_sync }` | 201 / 400 / 401 / 409 |
| POST | `/api/mercado/favoritos` | Bearer | `{ simbolo_id }` | `{ favorito: true }` | 201 / 400 / 401 / 404 |
| DELETE | `/api/mercado/favoritos/:simboloId` | Bearer | — | — (204) | 204 / 401 / 404 |
| GET | `/api/valoracion` | Bearer | Query: `mercado=nyse\|bvl` | `{ mercado, actualizado_en, simbolos: [{ simbolo, fair_value, minimo, maximo, mediana, moneda, modelos_incluidos, modelos_total, fecha_corte, periodo_fin, actualizado_en, disponible, es_override, analista }] }` | 200 / 400 / 401 |
| GET | `/api/valoracion/:mercado/:simbolo` | Bearer | — | Detalle: `disponible`, `promedio`, `minimo`, `maximo`, `modelos[12]`, `supuestos`, `fundamentales`, `fuente`, `precio`, `potencial_pct`, `es_override`, `tiene_overrides`, `analista` | 200 / 400 / 401 / 404 |
| PUT | `/api/valoracion/:mercado/:simbolo/supuestos` | Bearer | `{ overrides: { wacc?, crecimiento?, crecimiento_terminal?, margen_fcf?, margen_ebitda?, multiplos?, multiplos_salida? } }` | Detalle recalculado con nueva versión de usuario | 200 / 400 / 401 / 404 |
| DELETE | `/api/valoracion/:mercado/:simbolo/supuestos` | Bearer | — | Detalle base (restaura supuestos) | 200 / 400 / 401 / 404 |
| POST | `/api/valoracion/sync` | `x-sync-secret` | `{ mercado?, simbolos? }` | `{ mercado, fundamentales, valoraciones }` | 200 / 400 / 401 / 503 |

---

## 12. Variables de entorno

### Backend (`server/.env`)
| Variable | Dev local | Producción (Vercel) |
|---|---|---|
| `PORT` | `5001` | (no aplica; inyectado por Vercel) |
| `DATABASE_URL` | clúster local `:5434` o Supabase `:6543` | Supabase Transaction pooler `:6543` |
| `DATABASE_SSL` | `false` (local) / `true` (Supabase) | `true` |
| `PG_POOL_MAX` | `10` (opcional) | `3` |
| `JWT_SECRET` | valor de dev | valor aleatorio fuerte |
| `JWT_REFRESH_SECRET` | valor de dev | valor aleatorio fuerte distinto |
| `ACCESS_TOKEN_TTL` | `30m` | `30m` |
| `REFRESH_TOKEN_TTL` | `30d` | `30d` |
| `CORS_ORIGINS` | `http://localhost:5180,http://127.0.0.1:5180` | `https://devfinanzas.vercel.app` |
| `ALLOW_VERCEL_PREVIEWS` | `false` | `true` |
| `MARKET_CACHE_TTL_SECONDS` | `300` (opcional) | `300` |
| `EVENT_SYNC_SCHEDULER` | `true` (opcional) | no aplica en serverless |
| `EVENT_SYNC_SECRET` | valor de dev | secreto para cron externo |
| `EVENT_SYNC_TZ` | `America/Lima` | `America/Lima` |
| `EVENT_SYNC_HOURS` | `10,13,17` | `10,13,17` |
| `EVENT_SYNC_INICIAL_DESDE` | `2026-09-01` | `2026-09-01` |
| `EVENT_SYNC_INICIAL_HASTA` | `2027-03-30` | `2027-03-30` |
| `ALPHA_VANTAGE_API_KEY` | `demo` (limitado) | key real recomendada |
| `SEC_USER_AGENT` | `dev-finanzas/1.0 (contacto@finanzas.local)` | identificar contacto real |
| `FUNDAMENTALS_SYNC_CONCURRENCY` | `2` (opcional) | `2` |
| `VALORACION_SYNC_SECRET` | valor de dev | secreto para cron externo |
| `NOTICIAS_SYNC_SECRET` | valor de dev | secreto para cron externo |

### Frontend (`client/.env`)
| Variable | Dev local | Producción (Vercel) |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5001/api` | `https://devfinanzas-api.vercel.app/api` |
| `VITE_MARKET_REFRESH_MS` | `300000` (opcional) | `300000` |

> `VITE_*` se embebe en build: cambiarla exige redeploy del front.
> Los `.env` están en `.gitignore`; en producción las variables se definen en Vercel.

---

## 13. Ejecución local

### Requisitos
- Node.js ≥ 20.
- Binarios PostgreSQL 17 (`C:\Program Files\PostgreSQL\17\bin`).

### Base de datos local (clúster dedicado `:5434`)
```powershell
# arrancar
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "D:\opencode\dev\dev_finanzas\.pgdata" -l "D:\opencode\dev\dev_finanzas\.pgdata\server.log" -o "-p 5434" start
# detener
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "D:\opencode\dev\dev_finanzas\.pgdata" stop
```
Clúster dedicado en `.pgdata/` (ignorado por git), rol `finanzas` / BD `dev_finanzas`, auth `trust` local.

### Backend
```powershell
cd D:\opencode\dev\dev_finanzas\server
npm install
npm run db:setup   # migraciones + seed
npm run dev        # http://localhost:5001
```

### Frontend
```powershell
cd D:\opencode\dev\dev_finanzas\client
npm install
npm run dev        # http://localhost:5180
```

### Smoke test
```powershell
node D:\opencode\dev\dev_finanzas\server\scripts\smoke.mjs
```
Verifica: `health`, `login`, `dashboard`, `portafolios`, `detalle portafolio`, `activos`, `plantillas`, `noticias`, `noticias?misActivos=true`, `mercado?mercado=nyse`, `mercado?mercado=bvl`, `me`.

---

## 14. Despliegue (producción)

- **GitHub:** `luizhuaman/devFinanzas`, rama `master` (commits → auto-deploy en Vercel).
- **Vercel – Front (`devfinanzas`):** Root Directory `client`, framework **Vite**, build `npm run build`, output `dist`. Env: `VITE_API_URL=https://devfinanzas-api.vercel.app/api`.
- **Vercel – API (`devfinanzas-api`):** Root Directory `server`, framework **Express** (zero-config). Env: `DATABASE_URL` (Transaction pooler `:6543`), `DATABASE_SSL=true`, `PG_POOL_MAX=3`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `ALLOW_VERCEL_PREVIEWS=true`.
- **Supabase:** PostgreSQL gestionado. Para la API se usa el **Transaction pooler (:6543)**; para migraciones el Session pooler (:5432) o Transaction pooler.
- **Migraciones en prod:** se ejecutaron localmente con `npm run db:setup` apuntando `DATABASE_URL` al pooler de Supabase y `DATABASE_SSL=true`.

### Verificación productiva
| Check | Resultado |
|---|---|
| Front `https://devfinanzas.vercel.app/` | HTTP 200 |
| API `https://devfinanzas-api.vercel.app/api/health` | `{"status":"ok","db":"up"}` |
| CORS preflight desde el dominio del front | `204` + `Access-Control-Allow-Origin` correcto |
| Login + dashboard | 200 · valor 10140, costo 8455, P&L +1685, 4 posiciones |

---

## 15. Pruebas y verificación

- `npm run build` (client) compila correctamente.
- `node --check` sobre archivos del backend OK.
- Smoke manual contra local y producción OK.
- **Pendiente:** tests automatizados (Vitest/Supertest), E2E (Playwright) y CI (GitHub Actions).

---

## 16. Limitaciones conocidas y deuda técnica

1. **Precios sin CRUD/API** (solo modelo + seed). Sin edición/eliminación de movimientos ni de plantillas (las plantillas son inmutables; los cambios se hacen creando una nueva versión). Intercambio de activos queda como opción futura deshabilitada.
2. **Importación CSV** no implementada (fase 2).
3. **FX multi-moneda** no aplicado (todo USD; `tipo_cambio` sin uso).
4. **Sesión en `localStorage`** (riesgo XSS); sin rotación/revocación de refresh; hardening con cookie `httpOnly` pendiente.
5. **Sin rate limiting** en auth/API; sin `helmet`/CSP.
6. **Sin validación de esquema** formal (Zod/Joi); validaciones manuales.
7. **Sin tests ni CI**.
8. **Sin RLS**; aislamiento por `usuario_id` en API.
9. **`render.yaml`** permanece en el repo (ya no se usa; puede eliminarse).
10. **Contraseña de BD** recomendada a rotar por exposición durante la configuración.
11. Paginación básica (`limit`/`offset`) solo en noticias; el resto de listados sin paginar (MVP). Noticias sin CRUD/admin ni carga automática desde fuentes externas.
12. **Cotizaciones de Mercado** dependen de endpoints públicos no oficiales (Yahoo Finance y TradingView scanner): pueden cambiar o limitar tráfico; hay caché de 5 min y datos con retraso de mercado (no streaming tick a tick). Yahoo Finance no actualiza la BVL (último dato 2019), por eso BVL usa TradingView. El horario de mercado (09:00–16:00 lun–vie hora Perú) no contempla feriados.
13. **Dashboard TWR**: se aproxima con los precios de cierre disponibles en `precios` y flujos externos de caja; no aplica conversión FX (métricas separadas por PEN/USD) ni calcula ganancias realizadas por ventas.

---

## 17. Roadmap

| Fase | Contenido |
|---|---|
| **2** | CRUD de activos/transacciones/precios; import CSV; más KPIs y drill-down; tendencia temporal. |
| **3** | Conversión FX multi-moneda; integración de precios de mercado; alertas. |
| **Calidad** | Vitest + Supertest + Playwright; GitHub Actions; rate limiting; helmet; validación Zod; cookies httpOnly. |
| **Ops** | Dominio propio; observabilidad; backups; monitoreo de uptime. |

---

## 18. Anexos

- **Credenciales y datos operativos:** `docs/USUARIOS_CREDENCIALES.md` (no versionado; incluido en `.gitignore`).
- **Script de smoke:** `server/scripts/smoke.mjs`.
- **Diagramas y decisiones:** ver [`ARQUITECTURA.md`](./ARQUITECTURA.md).

### Glosario
- **Portafolio:** conjunto de posiciones del usuario.
- **P&L:** ganancia/pérdida = valor actual − costo.
- **Pooler:** proxy de conexiones de Supabase (Transaction `:6543`, Session `:5432`).
- **Rail:** sidebar colapsado que muestra solo íconos.
