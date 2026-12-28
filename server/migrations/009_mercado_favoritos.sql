CREATE TABLE IF NOT EXISTS mercado_favoritos (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  simbolo_id uuid NOT NULL REFERENCES mercado_simbolos(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, simbolo_id)
);

CREATE INDEX IF NOT EXISTS idx_mercado_favoritos_usuario
  ON mercado_favoritos (usuario_id);
