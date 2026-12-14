# Dev Finanzas

Plataforma de portafolios de inversion: registra acciones locales y extranjeras, crea tus
portafolios y revisa dashboards de seguimiento de tus ganancias. Frontend web **mobile-first**.

## Stack

- **Frontend:** React 19 + Vite 8, hash routing, Recharts, `lucide-react`. Puerto `5180`.
- **Backend:** Node + Express 4, `pg` Pool, JWT + bcryptjs. Puerto `5001`.
- **Base de datos:** PostgreSQL (clúster dedicado local en `:5434`).
- **Deploy:** un repo GitHub -> Vercel (`client`) + Render/Railway (`server`) + Postgres gestionado.

## Estructura

```
dev_finanzas/
├─ client/   SPA mobile-first (Vite)
├─ server/   API Express + migraciones + seed
└─ render.yaml
```

## Requisitos

- Node.js >= 20
- Binarios de PostgreSQL 17 (`C:\Program Files\PostgreSQL\17\bin`)

## 1. Base de datos local (clúster dedicado)

Para no depender de la clave del usuario `postgres` del clúster existente, este proyecto usa un
**clúster PostgreSQL dedicado** en `.pgdata/` sobre el puerto **5434** (ya inicializado con el rol
`finanzas` y la BD `dev_finanzas`).

Arrancar / detener (Windows):

```powershell
# arrancar
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "D:\opencode\dev\dev_finanzas\.pgdata" -l "D:\opencode\dev\dev_finanzas\.pgdata\server.log" -o "-p 5434" start
# detener
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "D:\opencode\dev\dev_finanzas\.pgdata" stop
```

> El clúster corre como proceso, no como servicio; tras reiniciar la maquina hay que arrancarlo de
> nuevo. `.pgdata/` esta en `.gitignore`.
>
> Alternativa: usar tu clúster existente en `:5433` creando el rol/BD con psql (requiere la clave de
> `postgres`) y cambiar el puerto en `DATABASE_URL`.

## 2. Backend

```powershell
cd server
copy .env.example .env
# edita .env con tus credenciales
npm install
npm run db:setup   # migraciones + datos demo
npm run dev        # http://localhost:5001
```

Variables clave (`.env`):

```env
PORT=5001
DATABASE_URL=postgresql://finanzas:finanzas@127.0.0.1:5434/dev_finanzas
DATABASE_SSL=false
JWT_SECRET=cambia-esto
JWT_REFRESH_SECRET=cambia-esto-tambien
CORS_ORIGINS=http://localhost:5180
```

Usuario demo creado por el seed: **demo@finanzas.local / demo1234**.

Endpoints disponibles en esta fase:

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `GET /api/auth/me`
- `GET /api/portafolios` · `POST /api/portafolios`
- `GET /api/dashboard`

## 3. Frontend

```powershell
cd client
copy .env.example .env
npm install
npm run dev        # http://localhost:5180
```

`VITE_API_URL=http://localhost:5001/api`

## 4. Deploy: Vercel + Supabase

Arquitectura: **2 proyectos en Vercel** (front `client` + API `server`) y **Supabase** como Postgres.
La API Express corre como un **Vercel Function** (Vercel detecta Express con cero configuracion).

### 4.1 Supabase (base de datos)
1. Crea un proyecto en https://supabase.com (guarda la password de la BD).
2. Project Settings -> Database -> Connection string. Copia dos URIs:
   - **Session pooler** (puerto 5432): para **migraciones/seed** desde tu maquina.
   - **Transaction pooler** (puerto 6543): para la **API en Vercel** (serverless).
3. Aplica esquema + data demo apuntando a Supabase (session pooler):
   ```powershell
   cd server
   $env:DATABASE_URL="postgresql://postgres.XXXX:PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres"
   $env:DATABASE_SSL="true"
   npm run db:setup
   ```
   (Restaura tu `.env` local despues.)
4. Verifica en Supabase -> Table Editor que existan las tablas.

### 4.2 GitHub
```powershell
git add .
git commit -m "MVP dev_finanzas"
git branch -M main
git remote add origin https://github.com/USUARIO/dev_finanzas.git
git push -u origin main
```

### 4.3 Vercel - proyecto API (Root = server)
1. https://vercel.com/new -> importa el repo.
2. **Root Directory = `server`** (Framework: Express, autodetectado).
3. Environment Variables:
   - `DATABASE_URL` = Transaction pooler URI (puerto **6543**)
   - `DATABASE_SSL` = `true`
   - `PG_POOL_MAX` = `3`
   - `JWT_SECRET` / `JWT_REFRESH_SECRET` = valores aleatorios largos
   - `CORS_ORIGINS` = URL del front (ej. `https://devfinanzas.vercel.app`)
   - `ALLOW_VERCEL_PREVIEWS` = `true`
4. Deploy. Anota la URL (ej. `https://devfinanzas-api.vercel.app`).
5. Prueba: `https://devfinanzas-api.vercel.app/api/health` -> `{"status":"ok","db":"up"}`.

### 4.4 Vercel - proyecto Front (Root = client)
1. https://vercel.com/new -> importa el **mismo repo**.
2. **Root Directory = `client`** (Framework: Vite; build `npm run build`, output `dist`).
3. Environment Variable (Production y Preview):
   - `VITE_API_URL` = `https://devfinanzas-api.vercel.app/api`
4. Deploy. Anota la URL del front (ej. `https://devfinanzas.vercel.app`).
5. Vuelve al proyecto API y actualiza `CORS_ORIGINS` con esa URL; redeploy si hace falta.

### 4.5 Verificacion
- Abre el front, login `demo@finanzas.local / demo1234`, revisa el dashboard.
- Si hay error CORS, revisa que `CORS_ORIGINS` sea exactamente el origen del front (sin `/` final).

> Alternativa: la API tambien puede correr en Render/Railway (proceso persistente). En ese caso
> solo cambia el host de la API y `VITE_API_URL`.

### Notas

- El front usa **hash routing** (`#/dashboard`), asi no requiere rewrite SPA en Vercel.
- La sesion se **recuerda** (access + refresh token en `localStorage`). Para endurecer, mover el
  refresh a cookie `httpOnly` con CORS credentials.
- **FX:** el seed usa denominacion USD para simplificar. La conversion multi-moneda real entra
  en una fase posterior.
- **CSV import** y CRUD completo de transacciones: fase siguiente.
- **CI (GitHub Actions):** pendiente.
