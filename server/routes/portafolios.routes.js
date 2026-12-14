const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.descripcion, p.moneda_base, p.created_at,
              COUNT(t.id)::int AS transacciones
       FROM portafolios p
       LEFT JOIN transacciones t ON t.portafolio_id = p.id
       WHERE p.usuario_id = $1
       GROUP BY p.id
       ORDER BY p.created_at ASC`,
      [req.user.id]
    );
    return res.json({ portafolios: rows });
  } catch (err) {
    console.error('portafolios list error', err);
    return res.status(500).json({ error: 'Error al listar portafolios' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { nombre, descripcion, moneda_base } = req.body || {};
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre del portafolio es obligatorio' });
    }

    const moneda = String(moneda_base || 'USD').slice(0, 3).toUpperCase();
    const { rows } = await query(
      `INSERT INTO portafolios (usuario_id, nombre, descripcion, moneda_base)
       VALUES ($1, $2, $3, $4)
       RETURNING id, nombre, descripcion, moneda_base, created_at`,
      [req.user.id, String(nombre).trim(), descripcion || null, moneda]
    );

    return res.status(201).json({ portafolio: rows[0] });
  } catch (err) {
    console.error('portafolios create error', err);
    return res.status(500).json({ error: 'Error al crear portafolio' });
  }
});

module.exports = router;
