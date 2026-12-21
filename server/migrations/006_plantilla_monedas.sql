CREATE TABLE IF NOT EXISTS plantilla_monedas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plantilla_id uuid NOT NULL REFERENCES plantillas(id) ON DELETE CASCADE,
  moneda char(3) NOT NULL CHECK (moneda IN ('PEN', 'USD')),
  comision_compra_pct numeric(8,4) NOT NULL DEFAULT 0 CHECK (comision_compra_pct >= 0),
  comision_venta_pct numeric(8,4) NOT NULL DEFAULT 0 CHECK (comision_venta_pct >= 0),
  costo_operacion numeric(18,4) NOT NULL DEFAULT 0 CHECK (costo_operacion >= 0),
  impuesto_pct numeric(8,4) NOT NULL DEFAULT 0 CHECK (impuesto_pct >= 0),
  costo_deposito numeric(18,4) NOT NULL DEFAULT 0 CHECK (costo_deposito >= 0),
  costo_retiro numeric(18,4) NOT NULL DEFAULT 0 CHECK (costo_retiro >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plantilla_id, moneda)
);

CREATE INDEX IF NOT EXISTS idx_plantilla_monedas_plantilla
  ON plantilla_monedas (plantilla_id);

INSERT INTO plantilla_monedas
  (plantilla_id, moneda, comision_compra_pct, comision_venta_pct,
   costo_operacion, impuesto_pct, costo_deposito, costo_retiro)
SELECT id, moneda, comision_compra_pct, comision_venta_pct,
       0, 0, costo_deposito, costo_retiro
FROM plantillas
ON CONFLICT (plantilla_id, moneda) DO NOTHING;

ALTER TABLE plantillas
  DROP COLUMN IF EXISTS comision_compra_pct,
  DROP COLUMN IF EXISTS comision_venta_pct,
  DROP COLUMN IF EXISTS costo_deposito,
  DROP COLUMN IF EXISTS costo_retiro,
  DROP COLUMN IF EXISTS moneda;

ALTER TABLE transacciones
  ADD COLUMN IF NOT EXISTS costo_operacion numeric(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS impuesto numeric(18,4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transacciones_costo_operacion_check'
  ) THEN
    ALTER TABLE transacciones
      ADD CONSTRAINT transacciones_costo_operacion_check CHECK (costo_operacion >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transacciones_impuesto_check'
  ) THEN
    ALTER TABLE transacciones
      ADD CONSTRAINT transacciones_impuesto_check CHECK (impuesto >= 0);
  END IF;
END $$;
