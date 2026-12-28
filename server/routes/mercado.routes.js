const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { getCotizaciones, validarSimbolo, getSesionMercado } = require('../services/mercado.service');
const { syncEventos } = require('../services/eventos.service');
const { syncFundamentoSimbolo } = require('../services/fundamentos.service');
const { recalcularValoraciones } = require('../services/valoracion.service');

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

    const favRes = await query(
      'SELECT simbolo_id FROM mercado_favoritos WHERE usuario_id = $1',
      [req.user.id]
    );
    const favSet = new Set(favRes.rows.map((row) => row.simbolo_id));
    const rowBySymbol = new Map(rows.map((row) => [row.simbolo, row]));
    const simbolos = (result.simbolos || []).map((quote) => {
      const row = rowBySymbol.get(quote.simbolo);
      return {
        ...quote,
        simbolo_id: row ? row.id : null,
        favorito: row ? favSet.has(row.id) : false,
      };
    });

    return res.json({ ...result, simbolos, sesion: getSesionMercado() });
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

    let eventosSync = null;
    try {
      const syncResult = await syncEventos({
        modo: 'full',
        simbolos: new Set([simbolo]),
        logger: console.log,
      });
      eventosSync = syncResult.resultados.map((item) => ({
        fuente: item.fuente,
        estado: item.estado,
        insertados: item.insertados,
        actualizados: item.actualizados,
        eventos: item.eventos,
      }));
    } catch (err) {
      console.error('mercado add simbolo eventos sync error', err);
    }

    let valoracionSync = null;
    if (mercado === 'nyse') {
      try {
        const fundamentales = await syncFundamentoSimbolo({
          mercado,
          simbolo,
          logger: console.log,
        });
        const valoraciones = await recalcularValoraciones({
          mercado,
          simbolos: [simbolo],
          logger: console.log,
        });
        valoracionSync = {
          fundamentales: {
            estado: fundamentales.estado,
            tipo: fundamentales.tipo || null,
            snapshot_id: fundamentales.snapshotId || null,
          },
          valoraciones,
        };
      } catch (err) {
        console.error('mercado add simbolo valoracion sync error', err);
        valoracionSync = { estado: 'error', error: 'No se pudo calcular la valoracion' };
      }
    }

    return res
      .status(201)
      .json({ simbolo: rows[0], eventos_sync: eventosSync, valoracion_sync: valoracionSync });
  } catch (err) {
    console.error('mercado add simbolo error', err);
    return res.status(500).json({ error: 'Error al agregar simbolo' });
  }
});

router.post('/favoritos', authenticate, async (req, res) => {
  try {
    const simboloId = req.body?.simbolo_id;
    if (!simboloId) {
      return res.status(400).json({ error: 'Simbolo invalido' });
    }

    const exists = await query('SELECT id FROM mercado_simbolos WHERE id = $1', [simboloId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: 'Simbolo no encontrado' });
    }

    await query(
      `INSERT INTO mercado_favoritos (usuario_id, simbolo_id)
       VALUES ($1, $2)
       ON CONFLICT (usuario_id, simbolo_id) DO NOTHING`,
      [req.user.id, simboloId]
    );

    return res.status(201).json({ favorito: true });
  } catch (err) {
    console.error('mercado add favorito error', err);
    return res.status(500).json({ error: 'Error al agregar favorito' });
  }
});

router.delete('/favoritos/:simboloId', authenticate, async (req, res) => {
  try {
    const result = await query(
      `DELETE FROM mercado_favoritos
       WHERE usuario_id = $1 AND simbolo_id = $2
       RETURNING simbolo_id`,
      [req.user.id, req.params.simboloId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Favorito no encontrado' });
    }
    return res.status(204).end();
  } catch (err) {
    console.error('mercado remove favorito error', err);
    return res.status(500).json({ error: 'Error al quitar favorito' });
  }
});

module.exports = router;
