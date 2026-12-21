CREATE TABLE IF NOT EXISTS fundamentales_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mercado text NOT NULL CHECK (mercado IN ('nyse', 'bvl')),
  simbolo text NOT NULL,
  fecha_corte date NOT NULL DEFAULT CURRENT_DATE,
  periodo_fin date,
  moneda char(3) NOT NULL DEFAULT 'USD',
  fuente text NOT NULL,
  fuente_url text,
  fuente_fecha date,
  datos jsonb NOT NULL,
  raw jsonb,
  hash text NOT NULL,
  tipo text NOT NULL DEFAULT 'original'
    CHECK (tipo IN ('original', 'actualizacion', 'correccion_proveedor', 'reexpresion', 'nueva_estimacion')),
  reemplaza_id uuid REFERENCES fundamentales_snapshots(id),
  vigente boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fundamentales_snapshots_simbolo
  ON fundamentales_snapshots (mercado, simbolo, fecha_corte DESC);
CREATE INDEX IF NOT EXISTS idx_fundamentales_snapshots_hash
  ON fundamentales_snapshots (mercado, simbolo, hash);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fundamentales_snapshots_vigente
  ON fundamentales_snapshots (mercado, simbolo)
  WHERE vigente = true;

CREATE TABLE IF NOT EXISTS fundamentales_periodos (
  id bigserial PRIMARY KEY,
  snapshot_id uuid NOT NULL REFERENCES fundamentales_snapshots(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('ttm', 'anual', 'trimestral')),
  fecha_inicio date,
  fecha_fin date,
  datos jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fundamentales_periodos_snapshot
  ON fundamentales_periodos (snapshot_id, tipo, fecha_fin DESC);

CREATE TABLE IF NOT EXISTS valoracion_benchmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mercado text CHECK (mercado IN ('nyse', 'bvl')),
  simbolo text,
  industria text,
  sector text,
  metrica text NOT NULL,
  valor numeric(18, 6) NOT NULL,
  fuente text,
  fecha_dato date,
  vigente boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_valoracion_benchmarks_scope
  ON valoracion_benchmarks (mercado, simbolo, industria, sector, metrica)
  WHERE vigente = true;

CREATE TABLE IF NOT EXISTS valoracion_supuestos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  mercado text NOT NULL CHECK (mercado IN ('nyse', 'bvl')),
  simbolo text NOT NULL,
  overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, mercado, simbolo)
);

CREATE TABLE IF NOT EXISTS valoraciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES usuarios(id) ON DELETE CASCADE,
  mercado text NOT NULL CHECK (mercado IN ('nyse', 'bvl')),
  simbolo text NOT NULL,
  snapshot_id uuid NOT NULL REFERENCES fundamentales_snapshots(id),
  fecha_corte date NOT NULL,
  periodo_fin date,
  precio numeric(18, 6),
  moneda char(3) NOT NULL DEFAULT 'USD',
  modelos jsonb NOT NULL,
  promedio numeric(18, 6),
  minimo numeric(18, 6),
  maximo numeric(18, 6),
  mediana numeric(18, 6),
  modelos_incluidos int NOT NULL DEFAULT 0,
  modelos_total int NOT NULL DEFAULT 12,
  supuestos jsonb NOT NULL,
  supuestos_hash text NOT NULL,
  metodologia_version text NOT NULL DEFAULT 'ttm-v1',
  vigente boolean NOT NULL DEFAULT true,
  reemplaza_id uuid REFERENCES valoraciones(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_valoraciones_simbolo
  ON valoraciones (mercado, simbolo, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_valoraciones_usuario
  ON valoraciones (usuario_id, mercado, simbolo, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_valoraciones_base_vigente
  ON valoraciones (mercado, simbolo)
  WHERE vigente = true AND usuario_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_valoraciones_usuario_vigente
  ON valoraciones (usuario_id, mercado, simbolo)
  WHERE vigente = true AND usuario_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS valoracion_sync_log (
  id bigserial PRIMARY KEY,
  tipo text NOT NULL CHECK (tipo IN ('fundamentales', 'valoraciones', 'benchmarks')),
  mercado text,
  simbolos int NOT NULL DEFAULT 0,
  insertados int NOT NULL DEFAULT 0,
  actualizados int NOT NULL DEFAULT 0,
  errores jsonb NOT NULL DEFAULT '[]'::jsonb,
  detalle jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
