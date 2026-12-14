const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;

    const pfs = await query(
      'SELECT COUNT(*)::int AS n FROM portafolios WHERE usuario_id = $1',
      [userId]
    );

    const txCount = await query(
      `SELECT COUNT(*)::int AS n
       FROM transacciones t
       JOIN portafolios p ON p.id = t.portafolio_id
       WHERE p.usuario_id = $1`,
      [userId]
    );

    const { rows } = await query(
      `WITH pfs AS (
         SELECT id FROM portafolios WHERE usuario_id = $1
       ),
       latest AS (
         SELECT DISTINCT ON (activo_id) activo_id, precio_cierre
         FROM precios
         ORDER BY activo_id, fecha DESC
       ),
       pos AS (
         SELECT
           t.activo_id,
           SUM(CASE WHEN t.tipo = 'compra' THEN t.cantidad
                    WHEN t.tipo = 'venta' THEN -t.cantidad
                    ELSE 0 END) AS cantidad,
           SUM(CASE WHEN t.tipo = 'compra' THEN (t.cantidad * t.precio_unitario + t.comision)
                    WHEN t.tipo = 'venta' THEN -(t.cantidad * t.precio_unitario - t.comision)
                    ELSE 0 END) AS costo
         FROM transacciones t
         JOIN pfs ON pfs.id = t.portafolio_id
         GROUP BY t.activo_id
       )
       SELECT
         a.simbolo,
         a.nombre,
         a.tipo,
         a.mercado,
         a.moneda,
         pos.cantidad::float8 AS cantidad,
         pos.costo::float8 AS costo,
         COALESCE(l.precio_cierre, 0)::float8 AS precio_actual,
         (pos.cantidad * COALESCE(l.precio_cierre, 0))::float8 AS valor_actual
       FROM pos
       JOIN activos a ON a.id = pos.activo_id
       LEFT JOIN latest l ON l.activo_id = pos.activo_id
       ORDER BY valor_actual DESC`,
      [userId]
    );

    const distribucion = rows.filter((row) => Number(row.cantidad) > 0);
    const valorActual = distribucion.reduce((sum, row) => sum + Number(row.valor_actual), 0);
    const costo = distribucion.reduce((sum, row) => sum + Number(row.costo), 0);
    const pnl = valorActual - costo;
    const rentabilidad = costo > 0 ? (pnl / costo) * 100 : 0;

    return res.json({
      kpis: {
        portafolios: pfs.rows[0].n,
        transacciones: txCount.rows[0].n,
        posiciones: distribucion.length,
        valor_actual: valorActual,
        costo,
        pnl,
        rentabilidad_pct: rentabilidad,
      },
      distribucion,
    });
  } catch (err) {
    console.error('dashboard error', err);
    return res.status(500).json({ error: 'Error al calcular el panel' });
  }
});

module.exports = router;
