CREATE TABLE IF NOT EXISTS brokers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plantillas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NOT NULL REFERENCES brokers(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  version int NOT NULL,
  vigente_desde date NOT NULL,
  comision_compra_pct numeric(8,4) NOT NULL DEFAULT 0 CHECK (comision_compra_pct >= 0),
  comision_venta_pct numeric(8,4) NOT NULL DEFAULT 0 CHECK (comision_venta_pct >= 0),
  costo_deposito numeric(18,4) NOT NULL DEFAULT 0 CHECK (costo_deposito >= 0),
  costo_retiro numeric(18,4) NOT NULL DEFAULT 0 CHECK (costo_retiro >= 0),
  moneda char(3) NOT NULL DEFAULT 'PEN' CHECK (moneda IN ('PEN', 'USD')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (broker_id, version),
  UNIQUE (broker_id, vigente_desde)
);

CREATE INDEX IF NOT EXISTS idx_plantillas_broker_vigencia
  ON plantillas (broker_id, vigente_desde DESC);

ALTER TABLE portafolios
  ADD COLUMN IF NOT EXISTS broker_id uuid REFERENCES brokers(id) ON DELETE SET NULL;

ALTER TABLE transacciones
  ADD COLUMN IF NOT EXISTS plantilla_id uuid REFERENCES plantillas(id) ON DELETE SET NULL;

ALTER TABLE movimientos_efectivo
  ADD COLUMN IF NOT EXISTS plantilla_id uuid REFERENCES plantillas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS costo numeric(18,4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'movimientos_efectivo_costo_check'
  ) THEN
    ALTER TABLE movimientos_efectivo
      ADD CONSTRAINT movimientos_efectivo_costo_check CHECK (costo >= 0);
  END IF;
END $$;
