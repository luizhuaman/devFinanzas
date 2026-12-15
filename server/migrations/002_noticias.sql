CREATE TABLE IF NOT EXISTS noticias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  resumen text,
  fuente text NOT NULL,
  url text,
  fecha_publicacion date NOT NULL DEFAULT CURRENT_DATE,
  categoria text NOT NULL DEFAULT 'Empresas'
    CHECK (categoria IN ('Empresas', 'Economía', 'Mercados', 'Política', 'Tecnología')),
  simbolo text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_noticias_fecha ON noticias (fecha_publicacion DESC);
CREATE INDEX IF NOT EXISTS idx_noticias_categoria ON noticias (categoria);
CREATE INDEX IF NOT EXISTS idx_noticias_simbolo ON noticias (simbolo);
