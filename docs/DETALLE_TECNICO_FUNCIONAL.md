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
| **Transacciones** | Compras, ventas y dividendos por portafolio/activo. | 🟡 Modelo + seed; vista placeholder |
| **Precios** | Precios de cierre por activo y fecha para valuación. | 🟡 Modelo + seed; sin API/UI |
| **Dashboard** | KPIs, distribución por activo y Local vs Extranjero. | ✅ Implementado |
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
1. En `#/portafolios`, el usuario escribe un nombre y envía.
2. `POST /api/portafolios` inserta con `usuario_id` del token (moneda base por defecto `USD`).
3. La vista recarga la lista (`GET /api/portafolios`).

### 6.5 Dashboard
1. `GET /api/dashboard` ejecuta la consulta CTE (sección 9.4).
2. El front muestra: 4 KPI cards, Pie de distribución por activo, Bar de Local vs Extranjero y lista de posiciones.

### 6.6 Tema y menú
- Ícono luna/sol alterna `data-theme` en `<html>` y persiste en `localStorage` (`df_theme`).
- Flecha `‹`/`›` pliega el sidebar de 250px a 72px mostrando solo íconos y el logo resumido `DF` (D en color texto, F en azul); persiste en `localStorage` (`df_sidebar`).

---

## 7. Funcionalidad por pantalla

| Vista | Hash | Funciones | Estado |
|---|---|---|---|
| Login | `#/login` | Email/contraseña, ingreso, enlace a registro, toggle de tema. | ✅ |
| Registro | `#/registro` | Nombre, email, contraseña, creación de cuenta, toggle de tema. | ✅ |
| Dashboard | `#/dashboard` | 4 KPIs, gráfico de distribución, gráfico Local vs Extranjero, posiciones. | ✅ |
| Portafolios | `#/portafolios` | Listar portafolios, crear nuevo. | ✅ |
| Movimientos | `#/transacciones` | Placeholder “Próximamente” (CRUD y CSV en fase 2). | 🟡 |
| Perfil | `#/perfil` | Nombre, email, rol, cerrar sesión. | ✅ |
| Shell / Layout | — | Sidebar plegable, bottom-nav móvil, topbar con toggle de tema. | ✅ |

Rutas protegidas: `dashboard`, `portafolios`, `transacciones`, `perfil`. Si no hay sesión, redirige a `#/login`. Si hay sesión y se visita `login`/`registro`, redirige a `#/dashboard`.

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
   │  └─ ThemeToggle.jsx
   └─ views/
      ├─ LoginView.jsx
      ├─ RegistroView.jsx
      ├─ DashboardView.jsx
      ├─ PortafoliosView.jsx
      ├─ TransaccionesView.jsx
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
- APIs expuestas: `authApi` (`login`, `register`, `me`), `dashboardApi.summary`, `portafoliosApi` (`list`, `create`).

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
│  └─ dashboard.routes.js
├─ db/migrate.js             # runner SQL + schema_migrations
├─ migrations/001_init.sql   # DDL
├─ scripts/setup_db.js       # migrate + seed demo
├─ scripts/smoke.mjs         # smoke test manual
└─ .env.example
```

### 9.2 `server.js`
- Carga `dotenv`, `express.json({ limit: '1mb' })`.
- **CORS**: función que permite orígenes en `CORS_ORIGINS` (lista separada por comas) y, si `ALLOW_VERCEL_PREVIEWS=true`, cualquier `https://<subdominio>.vercel.app`. Origen no permitido → `callback(null, false)`.
- Rutas montadas: `/api/auth`, `/api/portafolios`, `/api/dashboard`; `GET /` informativo; `GET /api/health`.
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
  - Portafolio “Mi portafolio global”.
  - 4 compras y 12 precios de ejemplo.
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
    date fecha
    numeric cantidad
    numeric precio_unitario
    numeric comision
    char moneda
    numeric tipo_cambio
    text notas
    timestamptz created_at
  }
  PRECIOS {
    uuid activo_id PK,FK
    date fecha PK
    numeric precio_cierre
    char moneda
  }
```

### Columnas y restricciones
- **usuarios**: `id uuid PK DEFAULT gen_random_uuid()`, `email text UNIQUE`, `rol CHECK ('admin','inversor')`, `activo bool DEFAULT true`.
- **portafolios**: `usuario_id FK → usuarios ON DELETE CASCADE`, `moneda_base char(3) DEFAULT 'USD'`.
- **activos**: `simbolo UNIQUE`, `tipo CHECK (accion|etf|bono|cripto|fondo)`, `mercado CHECK (local|extranjero)`.
- **transacciones**: `portafolio_id FK → portafolios ON DELETE CASCADE`, `activo_id FK → activos`, `tipo CHECK (compra|venta|dividendo)`, `cantidad/precio_unitario numeric(18,6)`, `comision numeric(18,4)`, `tipo_cambio numeric(18,6) DEFAULT 1`.
- **precios**: `PK (activo_id, fecha)`, `activo_id FK ON DELETE CASCADE`, `precio_cierre numeric(18,6)`.
- **schema_migrations**: `version text PK`, `applied_at timestamptz`.

### Índices
`idx_portafolios_usuario`, `idx_transacciones_portafolio`, `idx_transacciones_portafolio_fecha`, `idx_transacciones_activo`, `idx_precios_activo_fecha`.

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
| GET | `/api/portafolios` | Bearer | — | `{ portafolios: [...] }` | 200 / 401 |
| POST | `/api/portafolios` | Bearer | `{ nombre, descripcion?, moneda_base? }` | `{ portafolio }` | 201 / 400 |
| GET | `/api/dashboard` | Bearer | — | `{ kpis, distribucion }` | 200 / 401 |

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

### Frontend (`client/.env`)
| Variable | Dev local | Producción (Vercel) |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5001/api` | `https://devfinanzas-api.vercel.app/api` |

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
Verifica: `health`, `login`, `dashboard`, `portafolios`, `me`.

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

1. **Transacciones/activos/precios sin CRUD** (solo modelo + seed); vista Movimientos es placeholder.
2. **Importación CSV** no implementada (fase 2).
3. **FX multi-moneda** no aplicado (todo USD; `tipo_cambio` sin uso).
4. **Sesión en `localStorage`** (riesgo XSS); sin rotación/revocación de refresh; hardening con cookie `httpOnly` pendiente.
5. **Sin rate limiting** en auth/API; sin `helmet`/CSP.
6. **Sin validación de esquema** formal (Zod/Joi); validaciones manuales.
7. **Sin tests ni CI**.
8. **Sin RLS**; aislamiento por `usuario_id` en API.
9. **`render.yaml`** permanece en el repo (ya no se usa; puede eliminarse).
10. **Contraseña de BD** recomendada a rotar por exposición durante la configuración.
11. Sin paginación en listados (MVP).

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
