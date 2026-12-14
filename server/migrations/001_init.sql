CREATE TABLE IF NOT EXISTS usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  rol text NOT NULL DEFAULT 'inversor' CHECK (rol IN ('admin', 'inversor')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portafolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  descripcion text,
  moneda_base char(3) NOT NULL DEFAULT 'USD',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  simbolo text NOT NULL UNIQUE,
  nombre text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('accion', 'etf', 'bono', 'cripto', 'fondo')),
  mercado text NOT NULL CHECK (mercado IN ('local', 'extranjero')),
  bolsa text,
  moneda char(3) NOT NULL DEFAULT 'USD',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transacciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portafolio_id uuid NOT NULL REFERENCES portafolios(id) ON DELETE CASCADE,
  activo_id uuid NOT NULL REFERENCES activos(id),
  tipo text NOT NULL CHECK (tipo IN ('compra', 'venta', 'dividendo')),
  fecha date NOT NULL,
  cantidad numeric(18, 6) NOT NULL DEFAULT 0,
  precio_unitario numeric(18, 6) NOT NULL DEFAULT 0,
  comision numeric(18, 4) NOT NULL DEFAULT 0,
  moneda char(3) NOT NULL DEFAULT 'USD',
  tipo_cambio numeric(18, 6) NOT NULL DEFAULT 1,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS precios (
  activo_id uuid NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  precio_cierre numeric(18, 6) NOT NULL,
  moneda char(3) NOT NULL DEFAULT 'USD',
  PRIMARY KEY (activo_id, fecha)
);

CREATE INDEX IF NOT EXISTS idx_portafolios_usuario ON portafolios (usuario_id);
CREATE INDEX IF NOT EXISTS idx_transacciones_portafolio ON transacciones (portafolio_id);
CREATE INDEX IF NOT EXISTS idx_transacciones_portafolio_fecha ON transacciones (portafolio_id, fecha);
CREATE INDEX IF NOT EXISTS idx_transacciones_activo ON transacciones (activo_id);
CREATE INDEX IF NOT EXISTS idx_precios_activo_fecha ON precios (activo_id, fecha);
