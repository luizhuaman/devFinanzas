const express = require('express');
const { query, withTransaction } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { mapPlantilla } = require('../services/plantillas.service');

const router = express.Router();

const MONEDAS = ['PEN', 'USD'];

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function normalizeDate(value) {
  if (!value) return null;
  const str = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : null;
}

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function withEstado(plantilla, today, vigenteId) {
  let estado = 'historica';
  if (plantilla.vigente_desde > today) estado = 'programada';
  else if (plantilla.id === vigenteId) estado = 'vigente';
  return { ...plantilla, estado };
}

router.get('/', authenticate, async (req, res) => {
  try {
    const { rows: brokerRows } = await query(
      'SELECT id, nombre FROM brokers ORDER BY nombre ASC'
    );
    const { rows: plantillaRows } = await query(
      `SELECT id, broker_id, nombre, version, vigente_desde,
              comision_compra_pct, comision_venta_pct, costo_deposito, costo_retiro, moneda
       FROM plantillas
       ORDER BY vigente_desde DESC, version DESC`
    );

    const today = todayIso();
    const byBroker = new Map();
    for (const row of plantillaRows) {
      if (!byBroker.has(row.broker_id)) byBroker.set(row.broker_id, []);
      byBroker.get(row.broker_id).push(mapPlantilla(row));
    }

    const brokers = brokerRows.map((broker) => {
      const versiones = byBroker.get(broker.id) || [];
      const vigente = versiones
        .filter((p) => p.vigente_desde <= today)
        .sort((a, b) => (a.vigente_desde < b.vigente_desde ? 1 : -1))[0];
      return {
        id: broker.id,
        nombre: broker.nombre,
        plantillas: versiones.map((p) => withEstado(p, today, vigente?.id)),
      };
    });

    return res.json({ brokers });
  } catch (err) {
    console.error('plantillas list error', err);
    return res.status(500).json({ error: 'Error al listar plantillas' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const body = req.body || {};
    const brokerId = body.broker_id ? String(body.broker_id) : null;
    const brokerNombreRaw = String(body.broker_nombre || '').trim();
    const vigenteDesde = normalizeDate(body.vigente_desde);
    const compraPct = toNumber(body.comision_compra_pct ?? 0);
    const ventaPct = toNumber(body.comision_venta_pct ?? 0);
    const costoDeposito = toNumber(body.costo_deposito ?? 0);
    const costoRetiro = toNumber(body.costo_retiro ?? 0);
    const moneda = String(body.moneda || 'PEN').toUpperCase();

    if (!brokerId && !brokerNombreRaw) {
      return res.status(400).json({ error: 'Selecciona un broker o ingresa su nombre' });
    }
    if (!vigenteDesde) {
      return res.status(400).json({ error: 'Fecha de vigencia invalida' });
    }
    if (!(compraPct >= 0 && compraPct <= 100)) {
      return res.status(400).json({ error: 'El % de compra debe estar entre 0 y 100' });
    }
    if (!(ventaPct >= 0 && ventaPct <= 100)) {
      return res.status(400).json({ error: 'El % de venta debe estar entre 0 y 100' });
    }
    if (!(costoDeposito >= 0) || !(costoRetiro >= 0)) {
      return res.status(400).json({ error: 'Los costos no pueden ser negativos' });
    }
    if (!MONEDAS.includes(moneda)) {
      return res.status(400).json({ error: 'Moneda invalida (PEN o USD)' });
    }

    const outcome = await withTransaction(async (client) => {
      let broker = null;

      if (brokerId) {
        const { rows } = await client.query('SELECT id, nombre FROM brokers WHERE id = $1', [
          brokerId,
        ]);
        broker = rows[0];
        if (!broker) {
          const err = new Error('Broker no encontrado');
          err.status = 404;
          throw err;
        }
      } else {
        const { rows } = await client.query(
          'SELECT id, nombre FROM brokers WHERE LOWER(nombre) = LOWER($1)',
          [brokerNombreRaw]
        );
        broker = rows[0];
        if (!broker) {
          const inserted = await client.query(
            'INSERT INTO brokers (nombre) VALUES ($1) RETURNING id, nombre',
            [brokerNombreRaw]
          );
          broker = inserted.rows[0];
        }
      }

      const dup = await client.query(
        'SELECT id FROM plantillas WHERE broker_id = $1 AND vigente_desde = $2',
        [broker.id, vigenteDesde]
      );
      if (dup.rowCount > 0) {
        const err = new Error('Ya existe una version de este broker con esa fecha de vigencia');
        err.status = 409;
        throw err;
      }

      const versionRes = await client.query(
        'SELECT COALESCE(MAX(version), 0)::int + 1 AS next FROM plantillas WHERE broker_id = $1',
        [broker.id]
      );
      const version = versionRes.rows[0].next;
      const nombre = String(body.nombre || '').trim() || `${broker.nombre} v${version}`;

      const inserted = await client.query(
        `INSERT INTO plantillas
           (broker_id, nombre, version, vigente_desde, comision_compra_pct, comision_venta_pct,
            costo_deposito, costo_retiro, moneda)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, broker_id, nombre, version, vigente_desde,
                   comision_compra_pct, comision_venta_pct, costo_deposito, costo_retiro, moneda`,
        [broker.id, nombre, version, vigenteDesde, compraPct, ventaPct, costoDeposito, costoRetiro, moneda]
      );

      return { plantilla: mapPlantilla(inserted.rows[0]), broker };
    });

    return res.status(201).json({
      plantilla: outcome.plantilla,
      broker: outcome.broker,
    });
  } catch (err) {
    if (err.status === 400 || err.status === 404) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err.status === 409) {
      return res.status(409).json({ error: err.message });
    }
    console.error('plantillas create error', err);
    return res.status(500).json({ error: 'Error al crear plantilla' });
  }
});

module.exports = router;
