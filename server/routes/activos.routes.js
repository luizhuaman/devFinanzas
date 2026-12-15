const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const TIPOS = ['accion', 'etf', 'bono', 'cripto', 'fondo'];
const MERCADOS = ['local', 'extranjero'];

router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, simbolo, nombre, tipo, mercado, bolsa, moneda
       FROM activos
       ORDER BY simbolo ASC`
    );
    return res.json({ activos: rows });
  } catch (err) {
    console.error('activos list error', err);
    return res.status(500).json({ error: 'Error al listar activos' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const simbolo = String(req.body?.simbolo || '').trim().toUpperCase();
    const nombre = String(req.body?.nombre || '').trim();
    const tipo = String(req.body?.tipo || 'accion').toLowerCase();
    const mercado = String(req.body?.mercado || 'extranjero').toLowerCase();
    const bolsa = req.body?.bolsa ? String(req.body.bolsa).trim() : null;
    const moneda = String(req.body?.moneda || 'USD').slice(0, 3).toUpperCase();

    if (!/^[A-Z0-9.\-]{1,20}$/.test(simbolo)) {
      return res.status(400).json({ error: 'Simbolo invalido' });
    }
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre del activo es obligatorio' });
    }
    if (!TIPOS.includes(tipo)) {
      return res.status(400).json({ error: 'Tipo de activo invalido' });
    }
    if (!MERCADOS.includes(mercado)) {
      return res.status(400).json({ error: 'Mercado invalido' });
    }

    const existing = await query('SELECT id FROM activos WHERE simbolo = $1', [simbolo]);
    if (existing.rowCount > 0) {
      return res.status(409).json({ error: 'El simbolo ya existe en el catalogo' });
    }

    const { rows } = await query(
      `INSERT INTO activos (simbolo, nombre, tipo, mercado, bolsa, moneda)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, simbolo, nombre, tipo, mercado, bolsa, moneda`,
      [simbolo, nombre, tipo, mercado, bolsa, moneda]
    );

    return res.status(201).json({ activo: rows[0] });
  } catch (err) {
    console.error('activos create error', err);
    return res.status(500).json({ error: 'Error al crear activo' });
  }
});

module.exports = router;
