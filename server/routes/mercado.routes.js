const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { getCotizaciones, validarSimbolo, getSesionMercado } = require('../services/mercado.service');

const router = express.Router();

const MERCADOS = ['nyse', 'bvl'];

router.get('/', authenticate, async (req, res) => {
  try {
    const mercado = String(req.query.mercado || 'nyse').toLowerCase();
    if (!MERCADOS.includes(mercado)) {
      return res.status(400).json({ error: 'Mercado invalido (usa nyse o bvl)' });
    }

    const { rows } = await query(
      `SELECT id, mercado, simbolo, nombre, moneda, orden
       FROM mercado_simbolos
       WHERE mercado = $1
       ORDER BY orden ASC, nombre ASC`,
      [mercado]
    );

    if (rows.length === 0) {
      return res.json({
        mercado,
        fuente: mercado === 'bvl' ? 'TradingView' : 'Yahoo Finance',
        actualizado_en: new Date().toISOString(),
        stale: false,
        sesion: getSesionMercado(),
        simbolos: [],
      });
    }

    const result = await getCotizaciones(mercado, rows);
    return res.json({ ...result, sesion: getSesionMercado() });
  } catch (err) {
    console.error('mercado error', err);
    return res
      .status(502)
      .json({ error: 'No se pudieron obtener las cotizaciones en este momento' });
  }
});

router.post('/simbolos', authenticate, async (req, res) => {
  try {
    const mercado = String(req.body?.mercado || '').toLowerCase();
    const simbolo = String(req.body?.simbolo || '').trim().toUpperCase();

    if (!MERCADOS.includes(mercado)) {
      return res.status(400).json({ error: 'Mercado invalido (usa nyse o bvl)' });
    }
    if (!/^[A-Z0-9.\-]{1,12}$/.test(simbolo)) {
      return res.status(400).json({ error: 'Simbolo invalido' });
    }

    const existing = await query(
      'SELECT id FROM mercado_simbolos WHERE mercado = $1 AND simbolo = $2',
      [mercado, simbolo]
    );
    if (existing.rowCount > 0) {
      return res.status(409).json({ error: 'El simbolo ya esta en la lista' });
    }

    const meta = await validarSimbolo(mercado, simbolo);
    if (!meta) {
      return res
        .status(400)
        .json({ error: 'No se encontro cotizacion para el simbolo en ese mercado' });
    }

    const { rows } = await query(
      `INSERT INTO mercado_simbolos (mercado, simbolo, nombre, moneda, orden)
       VALUES ($1, $2, $3, $4, 999)
       RETURNING id, mercado, simbolo, nombre, moneda, orden`,
      [mercado, simbolo, meta.nombre, meta.moneda]
    );

    return res.status(201).json({ simbolo: rows[0] });
  } catch (err) {
    console.error('mercado add simbolo error', err);
    return res.status(500).json({ error: 'Error al agregar simbolo' });
  }
});

module.exports = router;
