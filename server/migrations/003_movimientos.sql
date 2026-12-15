CREATE TABLE IF NOT EXISTS movimientos_efectivo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portafolio_id uuid NOT NULL REFERENCES portafolios(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('deposito', 'retiro')),
  moneda char(3) NOT NULL DEFAULT 'USD' CHECK (moneda IN ('PEN', 'USD')),
  monto numeric(18,4) NOT NULL CHECK (monto > 0),
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_efectivo_portafolio_fecha
  ON movimientos_efectivo (portafolio_id, fecha);

ALTER TABLE transacciones
  ADD COLUMN IF NOT EXISTS dividendo_tipo text,
  ADD COLUMN IF NOT EXISTS monto numeric(18,4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transacciones_dividendo_tipo_check'
  ) THEN
    ALTER TABLE transacciones
      ADD CONSTRAINT transacciones_dividendo_tipo_check
      CHECK (dividendo_tipo IS NULL OR dividendo_tipo IN ('acciones', 'efectivo'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transacciones_monto_check'
  ) THEN
    ALTER TABLE transacciones
      ADD CONSTRAINT transacciones_monto_check CHECK (monto >= 0);
  END IF;
END $$;
