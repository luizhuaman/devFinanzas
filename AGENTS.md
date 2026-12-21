# AGENTS.md

Guía para agentes de código en `dev_finanzas`. Aplican a todo el repositorio salvo que exista
un `AGENTS.md` más específico en una subcarpeta.

## Proyecto

Plataforma de portafolios de inversión (acciones nacionales y extranjeras, efectivo,
dividendos, noticias, mercado y plantillas). UI y documentación en español; interfaz
**mobile-first**.

Monorepo con dos paquetes npm independientes:

- `client/`: SPA React 19 + Vite 8 (ESM, JSX, hash routing, CSS global). Puerto `5180`.
- `server/`: API Express 4 CommonJS + `pg`, JWT y bcryptjs. Puerto `5001`.
- **Base de datos:** PostgreSQL dedicado en `.pgdata/`, puerto `5434`.
- **Deploy:** `client` en Vercel, `server` como Vercel Function o Render/Railway.

No hay Cursor rules, Copilot instructions, ESLint, Prettier, TypeScript ni tests automatizados.

## Comandos

Trabaja siempre dentro de `client/` o `server/`; cada uno tiene su propio `package.json`.
Node.js >= 20. Los binarios de PostgreSQL se asumen en
`C:\Program Files\PostgreSQL\17\bin`.

### Base de datos local (PowerShell)

```powershell
# Arrancar (ajusta la ruta al repo; README muestra D:\opencode, aquí puede ser otra)
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "<repo>\.pgdata" -l "<repo>\.pgdata\server.log" -o "-p 5434" start
# Detener
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "<repo>\.pgdata" stop
```

`.pgdata/` está en `.gitignore` y corre como proceso, no como servicio. Tras reiniciar la
máquina hay que arrancarlo de nuevo.

### Backend (`workdir: server`)

```powershell
npm install
copy .env.example .env    # editar credenciales locales
npm run db:setup          # migraciones + datos demo
npm run dev               # node --watch server.js -> http://localhost:5001
npm start                 # producción
npm run db:migrate        # solo migraciones pendientes
npm run db:seed:noticias
npm run db:seed:mercado
npm run db:seed:carteras
npm run db:seed:eventos
npm run db:sync:precios
npm run db:sync:eventos
npm run db:sync:noticias         # RSS de Yahoo Finance, CNBC, MarketWatch, etc. -> BD
npm run db:seed:benchmarks       # benchmarks iniciales de valoración (editables)
npm run db:sync:fundamentales    # Yahoo Finance -> snapshots (sin recalcular)
npm run db:recalcular:valoraciones
npm run db:sync:valoraciones     # fundamentales + valoraciones
npm run check:valoracion         # asserts de fórmulas (MU, NVDA, CRM y exclusiones)
npm run db:backfill:efectivo
node scripts/smoke.mjs    # smoke manual con servidor y BD activos
```

Usuario demo del seed: `demo@finanzas.local / demo1234`. El smoke prueba health, login,
dashboard, portafolios, activos, plantillas, noticias, mercado, valoración y `/auth/me`.

### Frontend (`workdir: client`)

```powershell
npm install
copy .env.example .env    # VITE_API_URL=http://localhost:5001/api
npm run dev               # http://localhost:5180
npm run build             # salida en dist/
npm run preview
```

### Pruebas, lint y typecheck

- **No existe** suite de tests ni script `test` general. El motor de valoración tiene
  `npm run check:valoracion` (`node:assert`, sin BD) documentado en `server/package.json`.
- **No existe** script de lint ni typecheck. Verifica cambios de cliente con
  `npm run build`, cambios de API con `node scripts/smoke.mjs` (BD y servidor arriba) y
  cambios de valoración con `npm run check:valoracion`.
- No agregues dependencias de tooling (ESLint, Vitest, etc.) sin necesidad explícita.

### Valoración intrínseca (reglas de dominio)

- Catálogo fijo de **12 modelos**: 6 múltiplos (P/E, P/S, P/B, EV/EBITDA, EV/EBIT,
  EV/Revenue) y 6 DCF (5Y/10Y Revenue Exit, 5Y/10Y Growth Exit, 5Y/10Y EBITDA Exit).
- **EPV y DDM Stable Growth están excluidos siempre**; no se calculan ni se muestran.
- **Fair value = promedio aritmético de los modelos con datos**. Rango = mínimo–máximo.
  Un modelo sin datos o con resultado no válido se excluye del promedio, rango y conteo.
- Se usa **TTM literal**; no existen escenarios normalizados ni híbridos. Los supuestos
  (WACC, crecimiento, márgenes, salidas y múltiplos) son por símbolo/industria, editables
  y persistentes por usuario.
- Fundamentales y valoraciones se guardan como snapshots inmutables y versionados; la API
  lee de PostgreSQL y nunca sobrescribe versiones anteriores. Si el proveedor cambia un
  dato, se inserta una nueva versión (`actualizacion`, `correccion_proveedor`, etc.).
- Yahoo Finance (`yahoo-finance2`) es la fuente activa de fundamentales para `nyse`; BVL
  queda sin datos en esta fase. Si `moneda_financiera != moneda` de cotización, los 12
  modelos se excluyen para no mezclar unidades.
- El widget de Mercado (`FairValueCell`) muestra fair value, barra de rango y un icono
  `Info` que abre `ValoracionDetalleModal` (12 modelos, fundamentales y supuestos).

## Estilo del cliente (`client/`)

- ESM (`"type": "module"`). Indentación de 2 espacios, comillas simples, punto y coma y
  trailing commas en multilínea. Mantén ~100 columnas; el código existente sigue este formato.
- Orden de imports: paquetes externos, línea en blanco, luego imports relativos con
  extensión explícita `.js`/`.jsx`. Ejemplo: `import Modal from '../components/Modal.jsx'`.
- Componentes y vistas: funciones con `export default function Nombre()`. Hooks, utilidades
  y objetos API: exports nombrados.
- Vistas viven en `src/views/` (`*View.jsx`); componentes reutilizables en `src/components/`;
  modales de portafolio en `src/components/portfolio/`.
- Vistas autenticadas se cargan con `lazy()` en `App.jsx`. El routing es por hash
  (`#/dashboard`, `#/portafolios`, `#/portafolios/:id`); no hay react-router.
- Estado local con `useState`/`useEffect`. En cargas async usa un guard `alive` en el cleanup
  y estados `loading`/`error`; muestra errores en `<div className="card error">`.
- Toda llamada HTTP pasa por `src/services/api.js` (`request()` renueva tokens en 401).
  Agrupa endpoints en objetos (`portafoliosApi`, `dashboardApi`, etc.). No uses `fetch`
  directo en vistas.
- Tokens en `localStorage` mediante `getAccessToken`/`setTokens`/`clearTokens`. La sesión se
  gestiona en `src/context/AuthContext.jsx`; `useAuth()` lanza error fuera de `AuthProvider`.
  `ThemeContext.jsx` sigue el mismo patrón.
- Formato de moneda/números centralizado en `src/utils/format.js`.
- Estilos: clases globales en `src/index.css` (sin Tailwind ni CSS modules). Mobile-first,
  textos de UI y nombres de estado visibles en español. Iconos con `lucide-react`.
- Evita comentarios salvo que expliquen una decisión no obvia.

## Estilo del servidor (`server/`)

- CommonJS: `require` y `module.exports`. No cambies `"type": "commonjs"`.
- Capas: `routes/*.routes.js` (HTTP), `services/*.service.js` (lógica de dominio),
  `middleware/`, `config/db.js` (pool, `query`, `withTransaction`).
- Registra rutas nuevas en `server.js` bajo `/api/<recurso>`.
- SQL siempre parametrizado (`$1`, `$2`, ...). Nunca interpoles valores del usuario.
- Usa `withTransaction(async (client) => { ... })` para escrituras multi-paso y pasa
  `client` a helpers que participan en la transacción.
- Castea agregados numéricos en SQL (`::float8`, `::int`) y normaliza con `Number()`;
  redondea con `round4()` donde aplique. Los saldos y posiciones se calculan desde
  movimientos/transacciones, no se almacenan como verdad absoluta.
- Validación de entrada: devuelve `res.status(400).json({ error: 'Mensaje en español' })`.
  Valida números con `Number.isFinite` o comparaciones `!(valor > 0)`.
- Dentro de transacciones lanza `Error` con `err.status = 400` (o `404`); la ruta mapea
  `err.status` y usa 500 genérico para el resto.
- Cada handler envuelve en `try/catch`, registra contexto con `console.error('... error', err)`
  y responde `{ error: '...' }` en español. No expongas stack traces ni detalles internos.
- Rutas protegidas usan `authenticate`; filtra siempre por `req.user.id` y devuelve 404 si el
  recurso no pertenece al usuario. Respuestas exitosas: `201` al crear, `204` al borrar.
- Nombres: `snake_case` en columnas SQL y campos JSON de la API; `camelCase` en variables y
  funciones JS. Términos de dominio en español (`portafolio`, `transaccion`, `movimiento`,
  `plantilla`, `activo`, `efectivo`) mezclados con infraestructura en inglés.
- Migraciones: archivos nuevos numerados en `server/migrations/NNN_nombre.sql`; nunca edites
  una migración ya aplicada. `db/migrate.js` las aplica en orden y registra en
  `schema_migrations`.
- Plantillas: una versión (`plantillas`) tiene tarifas por moneda en `plantilla_monedas`
  (`PEN`/`USD`); resuelve siempre por fecha **y** moneda de la operación. Los costos
  calculados se guardan como snapshot en `transacciones`/`movimientos_efectivo`. Un
  portafolio exige un broker con al menos una plantilla con costos configurados.

## Entorno, seguridad y flujo

- Nunca commitees `client/.env` ni `server/.env`; actualiza solo `.env.example`.
- Variables clave del server: `PORT`, `DATABASE_URL`, `DATABASE_SSL`, `PG_POOL_MAX`,
  `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `ALLOW_VERCEL_PREVIEWS`.
- Eventos/calendario: `EVENT_SYNC_SCHEDULER`, `EVENT_SYNC_SECRET`, `EVENT_SYNC_TZ` (`America/Lima`),
  `EVENT_SYNC_HOURS` (`10,13,17`), `EVENT_SYNC_INICIAL_DESDE`/`EVENT_SYNC_INICIAL_HASTA`,
  `ALPHA_VANTAGE_API_KEY`, `SEC_USER_AGENT`. El sync solo usa símbolos de `mercado_simbolos`
  (`nyse`/`bvl`); `db:sync:eventos` es incremental tras la carga inicial y agregar un símbolo
  desde Mercado dispara un backfill full de eventos para ese símbolo.
- Valoración: `FUNDAMENTALS_SYNC_CONCURRENCY` (default `2`) y `VALORACION_SYNC_SECRET`
  (`POST /api/valoracion/sync` con `x-sync-secret`). Agregar un símbolo NYSE desde Mercado
  sincroniza sus fundamentales y calcula su valoración; BVL no tiene fundamentales aún.
- Noticias: `NOTICIAS_SYNC_SECRET` protege `POST /api/noticias/sync` (`x-sync-secret`). El
  sync usa RSS de Yahoo Finance (por símbolo), CNBC, MarketWatch, WSJ Markets, Investing.com,
  Nasdaq y The Motley Fool; `npm run db:sync:noticias` es idempotente por URL normalizada.
- Módulos del cliente: `Noticias` (solo noticias), `Calendar` (eventos), `Conocimiento` y
  `Declarito IA` (módulos informativos/placeholder). Las rutas viven en `App.jsx` y la
  navegación (sidebar + bottom-nav) en `Layout.jsx`; la bottom-nav es desplazable en móvil.
- En Vercel serverless usa connection string transaction pooler (`6543`), `PG_POOL_MAX=3` y
  `DATABASE_SSL=true`; las migraciones se corren con session pooler (`5432`).
- `client` usa `VITE_API_URL`; CORS debe coincidir exactamente con el origen del front (sin
  `/` final). El front usa hash routing para no requerir rewrites SPA.
- No commitees artefactos generados: `node_modules/`, `client/dist/`, `.pgdata/`, logs.
- Deploy y setup están descritos en `README.md`; arquitectura y detalle funcional en
  `docs/ARQUITECTURA.md` y `docs/DETALLE_TECNICO_FUNCIONAL.md`. Mantén esos documentos en
  español y actualízalos si cambias comportamiento o contratos de API.
- Antes de terminar: ejecuta la verificación aplicable (`npm run build` en `client`; smoke de
  API en `server`) y reporta solo lo que realmente comprobaste. No hay CI configurado.
