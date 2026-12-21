const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  MERCADOS,
  listarResumen,
  obtenerDetalle,
  guardarSupuestos,
  restaurarSupuestos,
  recalcularValoraciones,
} = require('../services/valoracion.service');
const { syncFundamentos } = require('../services/fundamentos.service');

const router = express.Router();

function resolverError(res, err, contexto) {
  if (err?.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(`${contexto} error`, err);
  return res.status(500).json({ error: `Error en ${contexto}` });
}

router.get('/', authenticate, async (req, res) => {
  try {
    const mercado = String(req.query.mercado || 'nyse').toLowerCase();
    if (!MERCADOS.includes(mercado)) {
      return res.status(400).json({ error: 'Mercado invalido (usa nyse o bvl)' });
    }
    const result = await listarResumen({ mercado, usuarioId: req.user.id });
    return res.json(result);
  } catch (err) {
    return resolverError(res, err, 'listar valoraciones');
  }
});

router.post('/sync', async (req, res) => {
  const configured = process.env.VALORACION_SYNC_SECRET;
  if (!configured) {
    return res.status(503).json({ error: 'Sincronizacion de valoraciones no configurada' });
  }
  const headerSecret = req.headers['x-sync-secret'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (headerSecret !== configured && bearer !== configured) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    const body = req.body || {};
    const mercado = String(body.mercado || 'nyse').toLowerCase();
    if (!MERCADOS.includes(mercado)) {
      return res.status(400).json({ error: 'Mercado invalido (usa nyse o bvl)' });
    }
    const simbolos = Array.isArray(body.simbolos)
      ? body.simbolos.map((s) => String(s).toUpperCase())
      : String(body.simbolos || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
    const fundamentales = await syncFundamentos({
      mercado,
      simbolos: simbolos.length ? simbolos : null,
      logger: console.log,
    });
    const valoraciones = await recalcularValoraciones({
      mercado,
      simbolos: simbolos.length ? simbolos : null,
      logger: console.log,
    });
    return res.json({ mercado, fundamentales, valoraciones });
  } catch (err) {
    console.error('valoracion sync error', err);
    return res.status(500).json({ error: 'Error al sincronizar valoraciones' });
  }
});

router.get('/:mercado/:simbolo', authenticate, async (req, res) => {
  try {
    const mercado = String(req.params.mercado || '').toLowerCase();
    const result = await obtenerDetalle({
      mercado,
      simbolo: req.params.simbolo,
      usuarioId: req.user.id,
    });
    return res.json(result);
  } catch (err) {
    return resolverError(res, err, 'obtener valoracion');
  }
});

router.put('/:mercado/:simbolo/supuestos', authenticate, async (req, res) => {
  try {
    const mercado = String(req.params.mercado || '').toLowerCase();
    const overrides = req.body?.overrides ?? req.body ?? {};
    const result = await guardarSupuestos({
      mercado,
      simbolo: req.params.simbolo,
      usuarioId: req.user.id,
      overrides,
    });
    return res.json(result);
  } catch (err) {
    return resolverError(res, err, 'guardar supuestos de valoracion');
  }
});

router.delete('/:mercado/:simbolo/supuestos', authenticate, async (req, res) => {
  try {
    const mercado = String(req.params.mercado || '').toLowerCase();
    const result = await restaurarSupuestos({
      mercado,
      simbolo: req.params.simbolo,
      usuarioId: req.user.id,
    });
    return res.json(result);
  } catch (err) {
    return resolverError(res, err, 'restaurar supuestos de valoracion');
  }
});

module.exports = router;
