const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { syncNoticias } = require('../services/noticias.service');

const router = express.Router();

const CATEGORIAS = ['Empresas', 'Economía', 'Mercados', 'Política', 'Tecnología'];

router.get('/', authenticate, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const categoria = String(req.query.categoria || '').trim();
    const misActivos = String(req.query.misActivos || '').toLowerCase() === 'true';
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const rawOffset = Number.parseInt(req.query.offset, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

    const conditions = [];
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(n.titulo ILIKE $${idx} OR n.resumen ILIKE $${idx} OR n.fuente ILIKE $${idx} OR n.simbolo ILIKE $${idx})`
      );
    }

    if (categoria && categoria !== 'Todos') {
      params.push(categoria);
      conditions.push(`n.categoria = $${params.length}`);
    }

    if (misActivos) {
      params.push(req.user.id);
      const idx = params.length;
      conditions.push(
        `n.simbolo IS NOT NULL AND UPPER(n.simbolo) IN (
           SELECT UPPER(a.simbolo)
           FROM transacciones t
           JOIN portafolios p ON p.id = t.portafolio_id
           JOIN activos a ON a.id = t.activo_id
           WHERE p.usuario_id = $${idx}
         )`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM noticias n ${where}`,
      params
    );

    const listParams = [...params, limit, offset];
    const { rows } = await query(
      `SELECT n.id, n.titulo, n.resumen, n.fuente, n.url, n.fecha_publicacion,
              n.categoria, n.simbolo
       FROM noticias n
       ${where}
       ORDER BY n.fecha_publicacion DESC, n.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );

    const noticias = rows.map((row) => ({
      ...row,
      fecha_publicacion:
        row.fecha_publicacion instanceof Date
          ? row.fecha_publicacion.toISOString().slice(0, 10)
          : row.fecha_publicacion,
    }));

    return res.json({
      noticias,
      categorias: CATEGORIAS,
      total: countResult.rows[0].total,
    });
  } catch (err) {
    console.error('noticias list error', err);
    return res.status(500).json({ error: 'Error al listar noticias' });
  }
});

router.post('/sync', async (req, res) => {
  const configured = process.env.NOTICIAS_SYNC_SECRET;
  if (!configured) {
    return res.status(503).json({ error: 'Sincronizacion de noticias no configurada' });
  }
  const headerSecret = req.headers['x-sync-secret'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (headerSecret !== configured && bearer !== configured) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    const body = req.body || {};
    const rawLimite = Number.parseInt(body.limite, 10);
    const limite = Number.isFinite(rawLimite) && rawLimite > 0 ? Math.min(rawLimite, 30) : 12;
    const simbolosYahoo = Array.isArray(body.simbolos)
      ? body.simbolos.map((item) => String(item).toUpperCase())
      : String(body.simbolos || '')
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean);
    const result = await syncNoticias({
      limite,
      simbolosYahoo: simbolosYahoo.length ? simbolosYahoo : null,
      logger: console.log,
    });
    return res.json(result);
  } catch (err) {
    console.error('noticias sync error', err);
    return res.status(500).json({ error: 'Error al sincronizar noticias' });
  }
});

module.exports = router;
