CREATE TABLE IF NOT EXISTS mercado_simbolos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mercado text NOT NULL CHECK (mercado IN ('nyse', 'bvl')),
  simbolo text NOT NULL,
  nombre text NOT NULL,
  moneda char(3) NOT NULL DEFAULT 'USD',
  orden int NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mercado, simbolo)
);

CREATE INDEX IF NOT EXISTS idx_mercado_simbolos_mercado ON mercado_simbolos (mercado, orden);
