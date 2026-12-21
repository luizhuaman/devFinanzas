CREATE TABLE IF NOT EXISTS eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  descripcion text,
  tipo text NOT NULL CHECK (tipo IN ('resultados', 'dividendos', 'juntas', 'otros')),
  fecha date NOT NULL,
  simbolo text,
  mercado text CHECK (mercado IN ('nyse', 'bvl')),
  estimado boolean NOT NULL DEFAULT false,
  fuente text NOT NULL,
  fuente_id text NOT NULL,
  fuente_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fuente, fuente_id)
);

CREATE INDEX IF NOT EXISTS idx_eventos_fecha ON eventos (fecha);
CREATE INDEX IF NOT EXISTS idx_eventos_tipo ON eventos (tipo);
CREATE INDEX IF NOT EXISTS idx_eventos_simbolo ON eventos (simbolo);

CREATE TABLE IF NOT EXISTS eventos_sync_estado (
  fuente text PRIMARY KEY,
  ultima_ejecucion timestamptz,
  ultimo_exito timestamptz,
  cursor_fecha date,
  ultima_ventana_desde date,
  ultima_ventana_hasta date,
  estado text,
  error text,
  resumen jsonb
);

CREATE TABLE IF NOT EXISTS eventos_sync_log (
  id bigserial PRIMARY KEY,
  fuente text NOT NULL,
  modo text NOT NULL,
  desde date,
  hasta date,
  insertados int NOT NULL DEFAULT 0,
  actualizados int NOT NULL DEFAULT 0,
  sin_cambios int NOT NULL DEFAULT 0,
  descartados int NOT NULL DEFAULT 0,
  estado text NOT NULL,
  error text,
  iniciado_en timestamptz NOT NULL DEFAULT now(),
  finalizado_en timestamptz
);
