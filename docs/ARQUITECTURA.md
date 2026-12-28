# DevFinanzas — Arquitectura

> **Versión:** MVP 1.0 · **Fecha:** 2026-12-14
> **Repositorio:** `https://github.com/luizhuaman/devFinanzas` (rama `master`)
> **Producción:** `https://devfinanzas.vercel.app` · **API:** `https://devfinanzas-api.vercel.app`
> **Base de datos:** Supabase (PostgreSQL) · **Dev local:** PostgreSQL 17 en `:5434`

Documentos relacionados:
- [`DETALLE_TECNICO_FUNCIONAL.md`](./DETALLE_TECNICO_FUNCIONAL.md) — funcionalidad, endpoints, modelo, operación.
- `USUARIOS_CREDENCIALES.md` — credenciales/datos operativos (**no versionado**, en `.gitignore`).

---

## 1. Visión y principios de diseño

DevFinanzas es una aplicación web de gestión de portafolios de inversión con arquitectura **SPA + API REST + PostgreSQL**, pensada para uso móvil y escritorio, desplegada en modalidad **serverless**.

| Principio | Aplicación concreta |
|---|---|
| **Desacoplamiento** | Frontend estático (Vite SPA) y backend API (Express) despliegan por separado. |
| **Mobile-first** | CSS base móvil; bottom-nav en móvil; sidebar plegable en escritorio. |
| **Serverless** | La API Express corre como una única **Vercel Function** (detección zero-config). |
| **DB gestionada** | PostgreSQL en Supabase con SSL y pooler orientado a serverless. |
| **Monorepo-lite** | Un repo GitHub con `client/` y `server/`; dos proyectos Vercel importan el mismo repo con distinto Root Directory. |
| **Config por entorno** | Variables de entorno (12-factor); `.env` local ignorado; secretos en Vercel. |
| **Auth stateless** | JWT access (30m) + refresh (30d), sin sesión en servidor. |
| **Aislamiento de datos** | Toda consulta se filtra por `usuario_id` derivado del token. |
| **Simplicidad deliberada** | Sin ORM (SQL con `pg`), sin framework de routing (hash router propio), sin librería de UI pesada. |

---

## 2. C4 Nivel 1 — Contexto

```mermaid
flowchart LR
  user["Inversor<br/>(navegador web / móvil)"]
  admin["Operador / DBA<br/>(Supabase Console · Vercel · GitHub)"]

  subgraph plataforma["DevFinanzas (producción)"]
    web["SPA React + Vite<br/>Vercel Hosting"]
    api["API Express<br/>Vercel Function"]
    db[("PostgreSQL<br/>Supabase")]
  end

  gh["GitHub<br/>luizhuaman/devFinanzas"]

  user -->|"HTTPS (SPA)"| web
  web -->|"HTTPS JSON + JWT<br/>/api/*"| api
  api -->|"TLS · Transaction pooler :6543"| db
  admin -->|"gestiona"| db
  admin -->|"gestiona deploys"| web
  gh -->|"push → auto-deploy"| web
  gh -->|"push → auto-deploy"| api
```

**Actores**
- **Inversor:** usuario final (registro/login, portafolios, dashboard).
- **Operador/DBA:** administra Supabase, Vercel y el repositorio.

**Sistemas**
- **DevFinanzas:** SPA + API + base de datos.
- **Supabase:** PostgreSQL gestionado (datos y pooler).
- **GitHub:** control de versiones y disparador de despliegues.
- **Vercel:** hosting del SPA y ejecución serverless de la API.

---

## 3. C4 Nivel 2 — Contenedores

```mermaid
flowchart TB
  subgraph cliente["Cliente"]
    browser["Navegador<br/>SPA React 19 + Vite 8"]
  end

  subgraph vercel["Vercel"]
    front["Proyecto devfinanzas<br/>Root: client · Vite<br/>static build / dist"]
    apifn["Proyecto devfinanzas-api<br/>Root: server · Express<br/>Vercel Function (Fluid compute)"]
  end

  subgraph supabase["Supabase"]
    pooler["Transaction pooler<br/>:6543"]
    pg[("PostgreSQL<br/>schema public")]
  end

  subgraph github["GitHub"]
    repo["Repo devFinanzas<br/>rama master"]
  end

  subgraph local["Entorno local (desarrollo)"]
    vite["Vite dev server :5180"]
    node["Node Express :5001"]
    localpg[("PostgreSQL 17 dedicado :5434<br/>.pgdata/")]
  end

  browser -->|"HTTPS"| front
  front -->|"fetch VITE_API_URL<br/>https://devfinanzas-api.vercel.app/api"| apifn
  apifn -->|"pg Pool + SSL"| pooler
  pooler --> pg
  repo -->|"auto-deploy client"| front
  repo -->|"auto-deploy server"| apifn
  vite -->|"REST /api"| node
  node -->|"pg Pool"| localpg
```

### Responsabilidades por contenedor

| Contenedor | Responsabilidad | Tecnología |
|---|---|---|
| **SPA** | UI, routing hash, estado de sesión/tema, render de gráficos, consumo de API. | React 19, Vite 8, Recharts, lucide-react, CSS propio. |
| **Front hosting** | Servir el build estático `dist/` con CDN + HTTPS. | Vercel (proyecto `devfinanzas`, Root `client`). |
| **API** | Autenticación, lógica de negocio, consultas SQL, health check, CORS. | Express 4, `pg`, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`. |
| **API runtime** | Ejecutar Express como función serverless (una sola Function). | Vercel Function (Node) con Fluid compute. |
| **DB pooler** | Multiplexar conexiones para clientes serverless. | Supabase Transaction pooler `:6543` (SSL). |
| **PostgreSQL** | Persistencia relacional (11 tablas). | Supabase Postgres. |
| **GitHub** | Fuente de verdad y disparador de deploys. | Repo `luizhuaman/devFinanzas`. |
| **Local** | Desarrollo y pruebas; clúster PG dedicado. | Vite `:5180`, Express `:5001`, PG `:5434`. |

---

## 4. C4 Nivel 3 — Componentes

### 4.1 Frontend (`client/src`)

```mermaid
flowchart LR
  subgraph spa["SPA React (client/src)"]
    main["main.jsx<br/>ThemeProvider > AuthProvider > App"]
    app["App.jsx<br/>hash router + lazy + Suspense"]
    layout["components/Layout.jsx<br/>sidebar · topbar · bottom-nav"]
    themeToggle["components/ThemeToggle.jsx"]
    authCtx["context/AuthContext.jsx"]
    themeCtx["context/ThemeContext.jsx"]
    api["services/api.js<br/>fetch + tokens + auto-refresh"]
    views["views/*<br/>Login · Registro · Dashboard<br/>Portafolios (carrusel + detalle) · Noticias · Mercado · Plantillas · Perfil<br/>modales portfolio/*"]
    css["index.css<br/>variables claro/oscuro · responsive"]
  end

  main --> themeCtx
  main --> authCtx
  main --> app
  app --> layout
  app --> views
  layout --> themeToggle
  layout --> authCtx
  themeToggle --> themeCtx
  views --> api
  views --> authCtx
  app --> css
```

| Componente | Responsabilidad |
|---|---|
| `main.jsx` | Monta React; envuelve con `ThemeProvider` y `AuthProvider`. |
| `App.jsx` | Resuelve ruta hash (`useHashRoute`), protege rutas, redirige según sesión, carga vistas lazy con `Suspense`. |
| `Layout.jsx` | Shell responsive: sidebar (marca, flecha de plegado, nav, logout), topbar (marca móvil, `ThemeToggle`), bottom-nav. Estado `df_sidebar`. |
| `ThemeToggle.jsx` | Botón luna/sol que llama `toggle()` de `ThemeContext`. |
| `AuthContext.jsx` | Estado `user`/`loading`, `login`, `register`, `logout`, `reload`; carga de sesión vía `authApi.me()`. |
| `ThemeContext.jsx` | Tema `light`/`dark`, persiste `df_theme`, aplica `data-theme` en `<html>`. |
| `services/api.js` | `API_URL`, gestión de tokens (`df_access`, `df_refresh`), `request()` con reintento por refresh ante 401, `refresh()`, APIs por dominio. |
| `views/*` | Login, Registro, Dashboard (rendimiento por moneda/broker, evolución con Recharts, TWR + modal), Portafolios (carrusel + detalle con editar/eliminar y selector PEN/USD), PortafolioDetalle (broker/plantillas, posiciones/movimientos/dividendos + modales), Noticias (solo RSS externos), Calendar (calendario de eventos), Mercado (NYSE/BVL, horario 09–16 hora Perú, refresh 5 min solo abierto, tabla a ancho completo con Rango 52 sem. + Fair value + Upside y pop-up de modelos/supuestos), Conocimiento, Declarito IA, Plantillas (brokers y versiones por vigencia), Perfil. |
| `FairValueCell.jsx` / `ValoracionDetalleModal.jsx` | Widget compacto de fair value (valor, rango mínimo–máximo y punto) e icono `Info`; modal con 12 modelos, fundamentales TTM y edición/restauración de supuestos. |
| `index.css` | Sistema de diseño con variables CSS, temas claro/oscuro, breakpoint `768px`, mobile-first. |

### 4.2 Backend (`server/`)

```mermaid
flowchart LR
  subgraph api["API Express (server)"]
    srv["server.js<br/>CORS · JSON · rutas · 404/error · listen guard · export app"]
    auth["routes/auth.routes.js<br/>register · login · refresh · me"]
    pf["routes/portafolios.routes.js<br/>GET · POST"]
    dash["routes/dashboard.routes.js<br/>GET (CTE valuación)"]
    news["routes/noticias.routes.js<br/>GET (filtros q · categoría · misActivos)"]
    market["routes/mercado.routes.js<br/>GET cotizaciones · POST símbolo"]
    marketSvc["services/mercado.service.js<br/>Yahoo Finance (NYSE) · TradingView (BVL) · caché"]
    activos["routes/activos.routes.js<br/>GET · POST activos"]
    plant["routes/plantillas.routes.js<br/>GET · POST plantillas versionadas"]
    plantSvc["services/plantillas.service.js<br/>resolverPlantilla(broker, fecha)"]
    mw["middleware/auth.js<br/>Bearer JWT → req.user"]
    db["config/db.js<br/>pg Pool (SSL, PG_POOL_MAX)"]
    mig["db/migrate.js<br/>runner SQL + schema_migrations"]
    seed["scripts/setup_db.js<br/>migrate + seed"]
    seedNews["scripts/seed_noticias.js<br/>migrate + seed noticias"]
    seedMarket["scripts/seed_mercado.js<br/>migrate + seed watchlist"]
    sql["migrations/*.sql<br/>001 · 002 · 004"]
  end

  srv --> auth
  srv --> pf
  srv --> dash
  srv --> news
  srv --> market
  srv --> activos
  srv --> plant
  auth --> mw
  auth --> db
  pf --> mw
  pf --> db
  dash --> mw
  dash --> db
  news --> mw
  news --> db
  market --> mw
  market --> db
  market --> marketSvc
  activos --> mw
  activos --> db
  plant --> mw
  plant --> db
  plant --> plantSvc
  pf --> plantSvc
  pf --> withTx["withTransaction (pg client)"]
  mig --> db
  mig --> sql
  seed --> mig
  seed --> db
  seedNews --> mig
  seedNews --> db
  seedMarket --> mig
  seedMarket --> db
```

| Componente | Responsabilidad |
|---|---|
| `server.js` | Configura Express, CORS, JSON, monta routers, 404/error handler, health, exporta `app` y omite `listen` en Vercel. |
| `routes/auth.routes.js` | Registro/login/refresh/me; bcrypt, emisión y verificación de JWT. |
| `routes/portafolios.routes.js` | Listado (con conteo de transacciones) y creación, scoped por usuario. |
| `routes/dashboard.routes.js` | KPIs y distribución por activo mediante CTE SQL + agregación JS. |
| `routes/noticias.routes.js` | Listado global de noticias con filtros (`q`, `categoria`, `misActivos`) y paginación básica; `POST /sync` protegido por `NOTICIAS_SYNC_SECRET`. |
| `services/noticias.service.js` | Sincronización RSS (Yahoo Finance por símbolo, CNBC, MarketWatch, WSJ Markets, Investing.com, Nasdaq, The Motley Fool), clasificación, detección de símbolo y deduplicación por URL. |
| `routes/eventos.routes.js` | Calendario de eventos por mes/tipo/mis activos y `POST /sync` protegido para cron externo. |
| `routes/mercado.routes.js` | Cotizaciones por mercado (watchlist), alta de símbolos validada contra el proveedor y favoritos por usuario (`GET` enriquecido con `simbolo_id`/`favorito`, `POST /favoritos`, `DELETE /favoritos/:simboloId`). |
| `services/mercado.service.js` | Yahoo Finance (NYSE: precio, apertura, rango 52s) y TradingView scanner (BVL: precio, apertura, rango 52s, EPS TTM, capitalización); calcula `cambio`/`cambio_pct` contra la apertura en ambos mercados. |
| `services/fundamentos.service.js` | Sincroniza fundamentales TTM y perspectiva de analistas (Yahoo `financialData` + `recommendationTrend`: objetivo medio/bajo/alto, nº analistas, recomendación y conteo) en snapshots append-only. `valoracion.service.js` expone `analista` como referencia separada sin alterar el Fair value; UI solo NYSE. |
| `services/mercado.service.js` | Integración con Yahoo Finance (NYSE/NASDAQ) y TradingView scanner (BVL); mapeo, caché TTL 300 s y fallback a caché stale. |
| `routes/activos.routes.js` | Catálogo de activos: listado y alta validada (usado por los modales de movimientos). |
| `routes/plantillas.routes.js` | Brokers y versiones de plantillas; configuración por moneda (`PEN`/`USD`) de comisiones `%` compra/venta, costo fijo de operación, `%` impuesto y costos fijos depósito/retiro; vigencia y estados vigente/programada/histórica. |
| `services/plantillas.service.js` | Resuelve la plantilla del broker vigente a una fecha y mapea sus campos numéricos/fechas. |
| `routes/portafolios.routes.js` | Listar/crear/editar/eliminar portafolio (nombre, descripción, broker); detalle (broker, plantillas, saldos, `totales_por_moneda`, posiciones, movimientos, dividendos); altas transaccionales calculando comisiones/costos con la plantilla vigente. |
| `routes/dashboard.routes.js` | Agregados por moneda y broker, historial de valor y TWR por periodo/moneda usando precios de cierre y flujos de caja. |
| `routes/valoracion.routes.js` | `GET /api/valoracion` (resumen), `GET /api/valoracion/:mercado/:simbolo` (detalle), `PUT/DELETE .../supuestos` (overrides por usuario) y `POST /api/valoracion/sync` protegido por secreto. |
| `services/valoracionModelos.js` | Motor puro de 12 modelos TTM; excluye EPV/DDM y modelos sin datos; devuelve modelos, promedio, rango y mediana. |
| `services/fundamentos.service.js` | Yahoo Finance (`yahoo-finance2`) → normalización TTM/períodos → snapshots inmutables en `fundamentales_snapshots`/`fundamentales_periodos`; detecta cambios por hash. |
| `services/valoracion.service.js` | Resuelve benchmarks y supuestos (base + overrides), calcula y persiste versiones en `valoraciones`, expone resumen/detalle y restauración; logs en `valoracion_sync_log`. |
| `config/valoracion.js` | Defaults y benchmarks iniciales por símbolo/industria/sector/global (editables y versionados en `valoracion_benchmarks`). |
| `middleware/auth.js` | Verifica `Bearer` con `JWT_SECRET` y adjunta `req.user`. |
| `config/db.js` | Pool `pg` compartido; SSL según `DATABASE_SSL`; `max` según `PG_POOL_MAX`. |
| `db/migrate.js` | Aplica migraciones pendientes en transacciones y registra en `schema_migrations`. |
| `scripts/setup_db.js` | Migraciones + seed idempotente (usuario demo, activos, portafolio, transacciones, precios). |
| `scripts/seed_noticias.js` | Migraciones + seed idempotente de noticias de ejemplo. |
| `scripts/sync_noticias.js` | Sincronización de noticias externas por RSS; `--limite`, `--simbolos`. |
| `scripts/sync_eventos.js` | Sincronizacion de eventos por adaptadores (Alpha Vantage, Yahoo, SEC, SMV), full/incremental, dry-run y estado por fuente. |
| `scripts/seed_eventos.js` | Seed de respaldo de eventos para el calendario mensual. |
| `scripts/seed_benchmarks.js` | Siembra/versiona benchmarks de valoración desde `config/valoracion.js`. |
| `scripts/sync_valoraciones.js` | Sincroniza fundamentales NYSE y recalcula valoraciones (`--solo-fundamentales` para solo snapshots). |
| `scripts/recalcular_valoraciones.js` | Recalcula valoraciones base y overrides desde los últimos snapshots sin llamar a Yahoo. |
| `scripts/check_valoracion.js` | Asserts de fórmulas, fixtures (MU/NVDA/CRM) y exclusiones. |
| `services/eventosScrapers.js` | Scraping/parseo normalizado de fuentes externas para eventos (Alpha Vantage, Yahoo, SEC, SMV y BVL DataOnDemand). |
| `services/eventos.service.js` | Orquestacion de sync, upsert idempotente, estado y logs. |
| `services/eventosScheduler.js` | Scheduler interno lun-vie 10:00/13:00/17:00 America/Lima. |
| `scripts/seed_mercado.js` | Migraciones + seed idempotente de watchlist (12 NYSE + 10 BVL). |
| `scripts/backfill_efectivo.js` | Depósito inicial idempotente en portafolios sin movimientos de efectivo. |
| `migrations/001_init.sql` | DDL de las 5 tablas base + índices. |
| `migrations/002_noticias.sql` | DDL de `noticias` + índices (`fecha`, `categoria`, `simbolo`). |
| `migrations/003_movimientos.sql` | DDL de `movimientos_efectivo` + columnas `dividendo_tipo`/`monto` en `transacciones`. |
| `migrations/004_mercado_simbolos.sql` | DDL de `mercado_simbolos` + índice `(mercado, orden)`. |
| `migrations/005_plantillas.sql` | DDL de `brokers`, `plantillas` (versionadas + vigencia); `portafolios.broker_id`, `plantilla_id` y `costo` en movimientos. |
| `migrations/006_plantilla_monedas.sql` | DDL de `plantilla_monedas` (tarifas por moneda), backfill desde `plantillas`; `costo_operacion` e `impuesto` en `transacciones`. |
| `migrations/007_eventos.sql` | DDL de `eventos`, `eventos_sync_estado` y `eventos_sync_log` para el calendario. |
| `migrations/008_valoracion.sql` | DDL de snapshots de fundamentales/períodos, benchmarks, supuestos, valoraciones versionadas y log de sync. |
| `migrations/009_mercado_favoritos.sql` | DDL de `mercado_favoritos` (PK usuario_id + simbolo_id, FKs en cascada) + índice por usuario. |

---

## 5. Arquitectura de datos

### 5.1 Modelo entidad-relación

```mermaid
erDiagram
  USUARIOS ||--o{ PORTAFOLIOS : "posee (1:N)"
  PORTAFOLIOS ||--o{ TRANSACCIONES : "registra (1:N)"
  ACTIVOS ||--o{ TRANSACCIONES : "referencia (1:N)"
  ACTIVOS ||--o{ PRECIOS : "cotiza (1:N)"

  USUARIOS {
    uuid id PK
    text nombre
    text email UK
    text password_hash
    text rol "admin | inversor"
    bool activo
    timestamptz created_at
  }
  PORTAFOLIOS {
    uuid id PK
    uuid usuario_id FK
    uuid broker_id FK "nullable"
    text nombre
    text descripcion
    char moneda_base "USD"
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
    char moneda "PEN|USD"
    numeric comision_compra_pct "8,4"
    numeric comision_venta_pct "8,4"
    numeric costo_operacion "18,4"
    numeric impuesto_pct "8,4"
    numeric costo_deposito "18,4"
    numeric costo_retiro "18,4"
  }
  BROKERS ||--o{ PLANTILLAS : "versiona (1:N)"
  PLANTILLAS ||--o{ PLANTILLA_MONEDAS : "configura por moneda (1:N)"
  BROKERS ||--o{ PORTAFOLIOS : "asociado (1:N)"
  ACTIVOS {
    uuid id PK
    text simbolo UK
    text nombre
    text tipo "accion|etf|bono|cripto|fondo"
    text mercado "local|extranjero"
    text bolsa
    char moneda "USD"
    timestamptz created_at
  }
  TRANSACCIONES {
    uuid id PK
    uuid portafolio_id FK
    uuid activo_id FK
    text tipo "compra|venta|dividendo"
    text dividendo_tipo "acciones|efectivo"
    uuid plantilla_id FK "nullable"
    date fecha
    numeric cantidad "18,6"
    numeric precio_unitario "18,6"
    numeric comision "18,4"
    char moneda "USD"
    numeric tipo_cambio "18,6"
    numeric monto "18,4"
    text notas
    timestamptz created_at
  }
  MOVIMIENTOS_EFECTIVO {
    uuid id PK
    uuid portafolio_id FK
    uuid plantilla_id FK "nullable"
    text tipo "deposito|retiro"
    char moneda "PEN|USD"
    numeric monto "18,4"
    numeric costo "18,4"
    date fecha
    text notas
    timestamptz created_at
  }
  PRECIOS {
    uuid activo_id PK,FK
    date fecha PK
    numeric precio_cierre "18,6"
    char moneda "USD"
  }
  NOTICIAS {
    uuid id PK
    text titulo
    text resumen
    text fuente
    text url
    date fecha_publicacion
    text categoria "Empresas|Economía|Mercados|Política|Tecnología"
    text simbolo "opcional (ticker)"
    timestamptz created_at
  }
  MERCADO_SIMBOLOS {
    uuid id PK
    text mercado "nyse|bvl"
    text simbolo
    text nombre
    char moneda "USD|PEN"
    int orden
    timestamptz created_at
  }
```

### 5.2 Integridad y restricciones
- `usuarios.email` UNIQUE; `rol` con `CHECK`.
- `portafolios.usuario_id` FK `ON DELETE CASCADE`.
- `transacciones.portafolio_id` FK `ON DELETE CASCADE`; `activo_id` FK.
- `precios` PK compuesta `(activo_id, fecha)`; `activo_id` FK `ON DELETE CASCADE`.
- `CHECK` en `activos.tipo`, `activos.mercado`, `transacciones.tipo`, `noticias.categoria`.
- `noticias` es un catálogo global (sin `usuario_id`); `simbolo` es texto libre (no FK) para permitir tickers sin activo registrado.
- `mercado_simbolos`: watchlist global con `UNIQUE (mercado, simbolo)` y `CHECK` en `mercado`.
- `mercado_favoritos`: favoritos por usuario (`PK (usuario_id, simbolo_id)`, ambas FK `ON DELETE CASCADE`, `created_at`). El caché de cotizaciones no guarda favoritos; se aplican por request tras leer caché.
- `movimientos_efectivo`: `portafolio_id` FK `ON DELETE CASCADE`, `tipo CHECK (deposito|retiro)`, `moneda CHECK (PEN|USD)`, `monto CHECK (> 0)`.
- `transacciones.dividendo_tipo CHECK (acciones|efectivo)` y `transacciones.monto CHECK (>= 0)` (migración 003).
- `plantillas`: `UNIQUE (broker_id, version)`, `UNIQUE (broker_id, vigente_desde)`; plantillas inmutables (se versionan).
- `plantilla_monedas` (migración 006): `UNIQUE (plantilla_id, moneda)`, `moneda CHECK (PEN|USD)`, porcentajes y costos `>= 0`; cada versión define tarifas independientes por moneda.
- `portafolios.broker_id`, `transacciones.plantilla_id` y `movimientos_efectivo.plantilla_id` FK `ON DELETE SET NULL`; `movimientos_efectivo.costo CHECK (>= 0)` (migración 005); `transacciones.costo_operacion` e `impuesto` `CHECK (>= 0)` (migración 006).
- Dinero y cantidades en `NUMERIC` (no flotantes).
- IDs `uuid` con `gen_random_uuid()`.
- Valoración (migración 008): `fundamentales_snapshots` y `valoraciones` son append-only; índices únicos parciales (`WHERE vigente = true`) garantizan una sola versión vigente por símbolo (y por usuario cuando hay overrides). Cada versión enlaza `reemplaza_id`; los cambios de proveedor/reexpresión se preservan como versiones nuevas sin sobrescribir. `valoracion_benchmarks` define prioridad símbolo > industria > sector > global.
- `fundamentales_periodos` y `valoracion_sync_log` son auxiliares de auditoría; `valoracion_supuestos` guarda overrides JSONB por usuario/símbolo.

### 5.3 Índices
| Índice | Tabla | Uso |
|---|---|---|
| `idx_portafolios_usuario` | `portafolios(usuario_id)` | Scoping por usuario |
| `idx_transacciones_portafolio` | `transacciones(portafolio_id)` | Agregados por portafolio |
| `idx_transacciones_portafolio_fecha` | `transacciones(portafolio_id, fecha)` | Series temporales (fase 2) |
| `idx_transacciones_activo` | `transacciones(activo_id)` | Join por activo |
| `idx_precios_activo_fecha` | `precios(activo_id, fecha)` | Último precio (`DISTINCT ON`) |
| `idx_noticias_fecha` | `noticias(fecha_publicacion DESC)` | Orden del listado |
| `idx_noticias_categoria` | `noticias(categoria)` | Filtro por categoría |
| `idx_noticias_simbolo` | `noticias(simbolo)` | Filtro “Mis activos” |
| `idx_mercado_simbolos_mercado` | `mercado_simbolos(mercado, orden)` | Watchlist por mercado |
| `idx_mercado_favoritos_usuario` | `mercado_favoritos(usuario_id)` | Favoritos del usuario |
| `idx_efectivo_portafolio_fecha` | `movimientos_efectivo(portafolio_id, fecha)` | Movimientos y saldo de efectivo |
| `idx_plantillas_broker_vigencia` | `plantillas(broker_id, vigente_desde DESC)` | Resolver versión vigente por fecha |

### 5.4 Migraciones
- Runner propio (`db/migrate.js`): tabla `schema_migrations(version, applied_at)`.
- Cada archivo `migrations/NNN_*.sql` se aplica **una vez**, dentro de una transacción (`BEGIN`…`COMMIT`); ante error hace `ROLLBACK`.
- **Idempotencia** del seed: evita duplicar usuario/activos y hace `UPSERT` de precios (ya no crea portafolio ni transacciones demo); el seed de noticias omite títulos ya existentes; el de mercado usa `ON CONFLICT (mercado, simbolo) DO NOTHING`; el backfill de efectivo solo actúa en portafolios sin movimientos de efectivo.
- Producción: se ejecutó `npm run db:setup` desde local apuntando al pooler de Supabase con `DATABASE_SSL=true`.

### 5.5 Flujo de valuación
```mermaid
flowchart LR
  u["usuario_id (token)"] --> pfs["pfs: portafolios del usuario"]
  pfs --> pos["pos: agrupar transacciones por activo<br/>cantidad neta · costo neto"]
  tx["transacciones"] --> pos
  pos --> out["posiciones"]
  act["activos"] --> out
  pr["precios: último cierre por activo"] --> out
  out --> kpi["KPIs:<br/>valor actual · costo · P&L · rentabilidad %"]
```

- `cantidad = Σ compras − Σ ventas + Σ dividendos en acciones`; `costo = Σ(compra: cant×precio + comisión + costo_operacion + impuesto) − Σ(venta: cant×precio − comisión − costo_operacion − impuesto)`.
- `valor_actual = cantidad × último_precio`; `P&L = valor_actual − costo`; `rentabilidad = P&L / costo × 100`.
- Se descartan posiciones con `cantidad ≤ 0`. Los dividendos en acciones liberadas aumentan cantidad con costo 0; los dividendos en efectivo no alteran cantidad.
- **Efectivo por moneda (portafolio):** `saldo = Σ depósitos(monto − costo) − Σ retiros(monto + costo) − Σ compras(cant×precio + comisión + costo_operacion + impuesto) + Σ ventas(cant×precio − comisión − costo_operacion − impuesto) + Σ dividendos efectivo(monto)`. Las compras validan saldo suficiente (o crean un depósito con “Nuevo fondo” en la misma transacción SQL).
- **Plantilla del broker:** cada portafolio referencia un `broker_id`; para un movimiento de fecha `F` y moneda `M` se usa la plantilla con `vigente_desde <= F` más reciente y su fila `plantilla_monedas` de moneda `M`. La comisión (`%` compra/venta), el costo fijo de operación, el impuesto (`%` del monto de compra o venta) y los costos fijos de depósito/retiro se calculan en el backend dentro de la transacción SQL y se guardan como snapshot (`plantilla_id`, `comision`, `costo_operacion`, `impuesto`/`costo`). Crear una nueva versión con fecha futura aplica automáticamente desde esa fecha sin alterar movimientos pasados.
- **Rendimiento (dashboard):** agrega posiciones y efectivo por moneda y broker; construye una serie histórica de valor con los precios de cierre disponibles y los flujos de caja, y calcula TWR encadenando retornos diarios `(V_t − flujo_t) / V_{t−1} − 1`. No hay conversión FX: PEN y USD se reportan por separado.
- **Horario de mercado:** `America/Lima`, lunes a viernes 09:00–16:00; fuera de ese rango el front pausa el polling (caché backend 300 s) y muestra badge “Mercado cerrado”.

---

## 6. Flujos y secuencias

### 6.1 Login
```mermaid
sequenceDiagram
  actor U as Usuario
  participant SPA as SPA React
  participant API as Express (Vercel Function)
  participant DB as Postgres (Supabase)

  U->>SPA: email + contraseña
  SPA->>API: POST /api/auth/login {email,password}
  API->>DB: SELECT usuario por email
  DB-->>API: fila (password_hash, rol, activo)
  API->>API: bcrypt.compare + sign access/refresh
  API-->>SPA: 200 {user, accessToken, refreshToken}
  SPA->>SPA: guarda tokens en localStorage
  SPA-->>U: redirige a #/dashboard
```

### 6.2 Carga de sesión con refresh automático
```mermaid
sequenceDiagram
  participant SPA as SPA React
  participant API as Express
  actor U as Usuario

  SPA->>API: GET /api/auth/me (Bearer access)
  alt access válido
    API-->>SPA: 200 {user}
  else access expirado (401)
    API-->>SPA: 401
    SPA->>API: POST /api/auth/refresh {refreshToken}
    alt refresh válido
      API-->>SPA: 200 {accessToken, refreshToken, user}
      SPA->>API: reintenta GET /api/auth/me
      API-->>SPA: 200 {user}
    else refresh inválido
      API-->>SPA: 401
      SPA->>SPA: limpia tokens
      SPA-->>U: muestra Login
    end
  end
```

### 6.3 Dashboard
```mermaid
sequenceDiagram
  participant SPA as DashboardView
  participant API as /api/dashboard
  participant DB as Postgres

  SPA->>API: GET /api/dashboard (Bearer)
  API->>API: authenticate → req.user.id
  API->>DB: CTE (pfs · latest · pos) + join activos
  DB-->>API: filas por activo (cantidad, costo, valor)
  API->>API: filtra cantidad>0 · totales · % rentabilidad
  API-->>SPA: 200 {kpis, distribucion}
  SPA->>SPA: KPI cards + Pie + Bar + posiciones
```

### 6.4 Crear portafolio
```mermaid
sequenceDiagram
  actor U as Usuario
  participant SPA as PortafoliosView
  participant API as /api/portafolios
  participant DB as Postgres

  U->>SPA: nombre del portafolio
  SPA->>API: POST /api/portafolios {nombre} (Bearer)
  API->>DB: INSERT ... usuario_id = req.user.id
  DB-->>API: portafolio creado
  API-->>SPA: 201 {portafolio}
  SPA->>API: GET /api/portafolios
  API-->>SPA: lista actualizada
```

### 6.5 CORS (preflight)
```mermaid
sequenceDiagram
  participant B as Navegador (origin front)
  participant API as Express
  B->>API: OPTIONS /api/auth/login (Origin)
  API->>API: ¿origin en CORS_ORIGINS o *.vercel.app?
  alt permitido
    API-->>B: 204 + Access-Control-Allow-Origin
  else no permitido
    API-->>B: sin cabecera CORS
  end
```

### 6.6 Pipeline de despliegue
```mermaid
flowchart LR
  dev["Desarrollador"] -->|"git push master"| gh["GitHub devFinanzas"]
  gh -->|"webhook"| vf["Vercel: devfinanzas<br/>Root client · Vite build"]
  gh -->|"webhook"| va["Vercel: devfinanzas-api<br/>Root server · Express Function"]
  vf --> cdn["CDN estático + HTTPS"]
  va --> supa["Supabase Postgres<br/>pooler :6543 SSL"]
```

---

## 7. Entornos y despliegue

### 7.1 Comparativa de entornos

| Aspecto | Local (desarrollo) | Producción |
|---|---|---|
| Front | Vite dev server `:5180` (`host:true`) | Vercel `devfinanzas` (estático + CDN) |
| API | Node Express `:5001` (`npm run dev`) | Vercel `devfinanzas-api` (Express Function) |
| DB | PostgreSQL 17 dedicado `:5434` (`.pgdata/`, rol `finanzas`, BD `dev_finanzas`) | Supabase Postgres vía Transaction pooler `:6543` |
| SSL DB | `DATABASE_SSL=false` | `DATABASE_SSL=true` |
| Front→API | `VITE_API_URL=http://localhost:5001/api` | `VITE_API_URL=https://devfinanzas-api.vercel.app/api` |
| CORS | `http://localhost:5180,http://127.0.0.1:5180` | `https://devfinanzas.vercel.app` + `ALLOW_VERCEL_PREVIEWS=true` |
| Secretos | `server/.env` (gitignored) | Vercel Environment Variables |
| Migraciones | `npm run db:setup` | Ejecutadas desde local contra Supabase (`db:setup`) |
| Repo/branch | `master` | `master` (Production Branch Vercel) |

### 7.2 Proyectos Vercel

| Proyecto | Root Directory | Framework | Build / Output | Variables clave |
|---|---|---|---|---|
| `devfinanzas` | `client` | Vite | `npm run build` → `dist` | `VITE_API_URL` |
| `devfinanzas-api` | `server` | Express (zero-config) | automático | `DATABASE_URL`, `DATABASE_SSL`, `PG_POOL_MAX`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `ALLOW_VERCEL_PREVIEWS` |

### 7.3 Red y seguridad de transporte
- Navegador → Vercel: **HTTPS** (TLS gestionado por Vercel).
- Vercel Function → Supabase: **TLS** vía Transaction pooler (`:6543`), validado con `DATABASE_SSL=true`.
- Autenticación entre SPA y API: `Authorization: Bearer <JWT>`.
- Repositorio → Vercel: integración GitHub (auto-deploy en push a `master`).

---

## 8. Runtime serverless de la API

- Vercel **detecta Express automáticamente** a partir de `server/server.js` (exporta `app` con `module.exports = app`), sin build/output manual.
- Toda la app Express se empaqueta como **una sola Vercel Function**; Express resuelve las rutas `/api/*` internamente.
- `server.js` evita `app.listen` cuando `process.env.VERCEL` está definido (en local sí escucha en `:5001`).
- **Fluid compute:** múltiples requests concurrentes por instancia; el `pg.Pool` (módulo) se reutiliza en instancias calientes.
- **Pool:** `PG_POOL_MAX=3` en Vercel; el pooler de Supabase multiplexa las conexiones de todas las instancias.
- **Cold starts:** posibles en la primera invocación; aceptables para MVP.
- **Límites Vercel:** bundle de la función ≤ 250 MB; función única con todas las rutas.

---

## 9. Seguridad

### 9.1 Autenticación y autorización
- Contraseñas con **bcrypt** (cost 10); nunca se devuelve `password_hash`.
- **Access token** JWT (`HS256`) con claims `{ sub, email, nombre, rol }`, TTL `30m`.
- **Refresh token** JWT con `{ sub, type: 'refresh' }`, TTL `30d`, firmado con secreto distinto.
- Endpoints protegidos por middleware `authenticate`; rutas de datos filtran por `req.user.id`.
- No se usa Supabase Auth ni RLS; el control de acceso es en la API.

### 9.2 Superficie de ataque y mitigaciones actuales
| Riesgo | Estado actual | Recomendación |
|---|---|---|
| Fuga de secretos | `.env` en `.gitignore`; secretos en Vercel | Rotar `DATABASE_URL` password y JWT secrets (hubo exposición) |
| XSS → robo de tokens | Tokens en `localStorage` | Migrar refresh a cookie `httpOnly; Secure; SameSite`; CSP |
| Fuerza bruta en login | Sin rate limiting | Añadir rate-limit + bloqueo progresivo |
| Fuerza bruta/abuso API | Sin rate limiting | Rate limiting por IP/usuario |
| Validación de entrada | Manual (checks básicos) | Esquema con Zod/Joi |
| Cabeceras HTTP | Express por defecto | `helmet` + CSP |
| CORS | Lista blanca + `*.vercel.app` (previews) | Restringir previews si no se usan |
| Revocación de sesión | No hay (stateless) | Lista negra/`token_version` o rotación de refresh |
| Acceso a BD | Pooler SSL + usuario postgres | Usuario dedicado con privilegios mínimos + RLS |
| Datos de demo | Usuario demo sembrado | Eliminar/deshabilitar en prod real |

### 9.3 Gestión de secretos
- Local: `server/.env` (ignorado por git).
- Producción: variables en Vercel (proyecto API) y `VITE_API_URL` en el proyecto front.
- **No** se versionan `.env`, `.pgdata/` ni `docs/USUARIOS_CREDENCIALES.md`.

---

## 10. Rendimiento y escalabilidad

### 10.1 Frontend
- **Code splitting:** vistas protegidas con `React.lazy` + `Suspense`.
- Bundle principal ≈ **74 KB gzip**; chunk de `DashboardView` (Recharts) ≈ **107 KB gzip** cargado solo al entrar al dashboard.
- CSS ≈ **3 KB gzip**; vistas secundarias < 2 KB c/u.
- Assets estáticos servidos por CDN de Vercel.

### 10.2 Backend y datos
- Agregación realizada en SQL (CTE) → payload pequeño al front.
- Índices en FKs y `(portafolio_id, fecha)`, `(activo_id, fecha)`.
- Pool `pg` acotado (`PG_POOL_MAX=3`) + pooler de Supabase.
- Cotizaciones de mercado con **caché en memoria TTL 300 s** (`MARKET_CACHE_TTL_SECONDS`) y auto-refresh del front cada 5 min; limita llamadas a Yahoo Finance/TradingView y tolera fallos devolviendo caché stale.
- Cotizaciones de mercado con **caché en memoria TTL 300 s** (`MARKET_CACHE_TTL_SECONDS`) y auto-refresh del front cada 5 min; limita llamadas a Yahoo Finance/TradingView y tolera fallos devolviendo caché stale.
- Endpoint `/api/health` para probes.

### 10.3 Límites actuales y palancas de escala
- Límite de bundle de función (250 MB) no es problema para el tamaño actual.
- Supabase free tier: pausa por inactividad, límites de conexiones/cómputo.
- Si crece la carga: subir plan Supabase, usar Session pooler/direct para tareas batch, mover API a proceso persistente (Render/Railway/ECS) sin cambiar el contrato REST, añadir caché (marts/vistas materializadas), réplicas de lectura.
- Sin paginación en listados (MVP).

---

## 11. Observabilidad y operación

| Elemento | Herramienta |
|---|---|
| Salud de API/DB | `GET /api/health` → `{status, db}` |
| Logs de función | Vercel → proyecto API → Logs / Observability |
| Logs de front | Vercel deployment logs |
| Base de datos | Supabase Dashboard (Table Editor, Schema Visualizer, logs) |
| Smoke test | `server/scripts/smoke.mjs` (health, login, dashboard, portafolios, me) |
| Backups | Supabase backups gestionados |
| Migraciones | `npm run db:setup` / `db:migrate` contra Supabase (session/transaction pooler) |
| Alertas/uptime | Pendiente (fase ops) |

---

## 12. Decisiones de arquitectura (ADRs)

| ID | Decisión | Contexto / motivo | Consecuencias |
|---|---|---|---|
| **ADR-001** | SPA React + Vite (no Next.js) | Simplicidad, alineado al stack del equipo, deploy estático barato. | Sin SSR; SEO no crítico para app tras login. |
| **ADR-002** | Express + PostgreSQL (no MySQL) | Postgres mejor para analítica/extensiones; Supabase lo ofrece gestionado. | Dependencia de Supabase en prod. |
| **ADR-003** | Vercel (front + API) + Supabase DB | Menos plataformas; Express zero-config en Vercel; Fluid compute. | Serverless: cold starts, pool acotado, límites de función. |
| **ADR-004** | JWT access+refresh en `localStorage` | "Recordar sesión" en móvil con backend stateless. | Riesgo XSS; sin revocación; hardening futuro. |
| **ADR-005** | Hash routing | Evita rewrites SPA y configuración extra en Vercel. | URLs con `#/`; menos amigables para SEO. |
| **ADR-006** | Mobile-first + sidebar plegable (rail con `DF`) | Uso principal desde móvil; escritorio con más espacio. | CSS propio con breakpoint `768px`; estado en `localStorage`. |
| **ADR-007** | Seed en USD (FX diferido) | Reducir alcance del MVP. | No hay conversión multi-moneda real; `tipo_cambio` sin uso. |
| **ADR-008** | Clúster PostgreSQL local dedicado (`:5434`) | No depender de la clave del `postgres` local existente; aislamiento. | Proceso manual (no servicio); comandos `pg_ctl`. |
| **ADR-009** | Runner de migraciones propio (SQL + `schema_migrations`) | Control total, dependencias mínimas, patrón conocido. | Sin herramientas como Prisma/Flyway; mantenimiento manual. |
| **ADR-010** | Sin ORM (SQL con `pg`) | Queries claras y control de rendimiento; menor peso. | SQL manual y mapeo manual de resultados. |
| **ADR-011** | Valoración TTM literal con snapshots inmutables | Evitar dependencia de actualizaciones futuras del proveedor y mantener trazabilidad; una sola metodología de 12 modelos (EPV/DDM excluidos) con fair value = promedio de modelos con datos. | Sin escenarios normalizados/híbridos; cada cambio de fundamentales, supuestos o metodología crea una nueva versión y conserva las anteriores. |

---

## 13. Evolución y roadmap arquitectónico

| Fase | Cambios previstos |
|---|---|
| **2 — Funcionalidad** | CRUD activos/transacciones/precios, import CSV, tendencias históricas, drill-down. |
| **3 — Datos** | Conversión FX, integración de precios de mercado (job), caché/vistas materializadas. |
| **Seguridad** | httpOnly refresh, rotación/revocación, rate limiting, helmet/CSP, validación Zod, usuario DB de privilegios mínimos/RLS. |
| **Calidad** | Vitest + Supertest + Playwright, GitHub Actions (lint/test/build), E2E contra preview. |
| **Ops** | Dominio propio, monitoreo/uptime, alertas, backups verificados, gestión de secretos (Vault/ESO si aplica). |
| **Escala** | Si la carga lo exige: API en contenedor persistente (Render/Railway/ECS) manteniendo el contrato REST; réplicas de lectura. |

---

## 14. Anexos

### 14.1 URLs
- Front producción: `https://devfinanzas.vercel.app`
- API producción: `https://devfinanzas-api.vercel.app` (health: `/api/health`)
- Repo: `https://github.com/luizhuaman/devFinanzas`

### 14.2 Mapa del repositorio
```
dev_finanzas/
├─ client/                  # SPA React + Vite (Root Vercel: client)
│  ├─ src/{views,components,context,services}
│  └─ index.html · vite.config.js · .env.example
├─ server/                  # API Express (Root Vercel: server)
│  ├─ server.js · config/db.js · middleware/auth.js
│  ├─ routes/*.routes.js
│  ├─ migrations/001_init.sql · db/migrate.js · scripts/setup_db.js
│  ├─ scripts/smoke.mjs
│  └─ .env.example
├─ docs/
│  ├─ DETALLE_TECNICO_FUNCIONAL.md
│  ├─ ARQUITECTURA.md
│  └─ USUARIOS_CREDENCIALES.md   (gitignored)
├─ render.yaml               # legado (no usado; puede eliminarse)
├─ .gitignore
└─ README.md
```

### 14.3 Glosario arquitectónico
- **SPA:** Single Page Application (React).
- **Vercel Function:** ejecución serverless de la API Express.
- **Fluid compute:** modelo de Vercel que permite concurrencia dentro de una instancia.
- **Transaction pooler:** proxy de Supabase en `:6543`, ideal para clientes serverless.
- **Session pooler:** proxy en `:5432`, orientado a conexiones largas/migraciones.
- **RAIL:** sidebar colapsado que conserva solo los íconos y el logo `DF`.
