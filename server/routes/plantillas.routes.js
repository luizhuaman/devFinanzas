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

function normalizarMonedas(body) {
  const raw = Array.isArray(body.monedas)
    ? body.monedas
    : body.moneda
      ? [
          {
            moneda: body.moneda,
            comision_compra_pct: body.comision_compra_pct,
            comision_venta_pct: body.comision_venta_pct,
            costo_operacion: body.costo_operacion,
            impuesto_pct: body.impuesto_pct,
            costo_deposito: body.costo_deposito,
            costo_retiro: body.costo_retiro,
          },
        ]
      : [];

  if (raw.length === 0) {
    return { error: 'Agrega al menos una moneda a la plantilla' };
  }

  const seen = new Set();
  const monedas = [];
  for (const item of raw) {
    const moneda = String(item?.moneda || '').toUpperCase();
    if (!MONEDAS.includes(moneda)) {
      return { error: 'Moneda invalida (PEN o USD)' };
    }
    if (seen.has(moneda)) {
      return { error: `La moneda ${moneda} esta duplicada en la plantilla` };
    }
    seen.add(moneda);

    const compraPct = toNumber(item.comision_compra_pct ?? 0);
    const ventaPct = toNumber(item.comision_venta_pct ?? 0);
    const impuestoPct = toNumber(item.impuesto_pct ?? 0);
    const costoOperacion = toNumber(item.costo_operacion ?? 0);
    const costoDeposito = toNumber(item.costo_deposito ?? 0);
    const costoRetiro = toNumber(item.costo_retiro ?? 0);

    if (!(compraPct >= 0 && compraPct <= 100)) {
      return { error: `El % de compra en ${moneda} debe estar entre 0 y 100` };
    }
    if (!(ventaPct >= 0 && ventaPct <= 100)) {
      return { error: `El % de venta en ${moneda} debe estar entre 0 y 100` };
    }
    if (!(impuestoPct >= 0 && impuestoPct <= 100)) {
      return { error: `El % de impuesto en ${moneda} debe estar entre 0 y 100` };
    }
    if (!(costoOperacion >= 0)) {
      return { error: `El costo de operacion en ${moneda} no puede ser negativo` };
    }
    if (!(costoDeposito >= 0)) {
      return { error: `El costo de deposito en ${moneda} no puede ser negativo` };
    }
    if (!(costoRetiro >= 0)) {
      return { error: `El costo de retiro en ${moneda} no puede ser negativo` };
    }

    monedas.push({
      moneda,
      comision_compra_pct: compraPct,
      comision_venta_pct: ventaPct,
      costo_operacion: costoOperacion,
      impuesto_pct: impuestoPct,
      costo_deposito: costoDeposito,
      costo_retiro: costoRetiro,
    });
  }

  return { monedas };
}

router.get('/', authenticate, async (req, res) => {
  try {
    const { rows: brokerRows } = await query(
      'SELECT id, nombre FROM brokers ORDER BY nombre ASC'
    );
    const { rows: plantillaRows } = await query(
      `SELECT id, broker_id, nombre, version, vigente_desde
       FROM plantillas
       ORDER BY vigente_desde DESC, version DESC`
    );
    const { rows: tarifaRows } = await query(
      `SELECT plantilla_id, moneda, comision_compra_pct, comision_venta_pct,
              costo_operacion, impuesto_pct, costo_deposito, costo_retiro
       FROM plantilla_monedas
       ORDER BY plantilla_id, moneda`
    );

    const tarifasByPlantilla = new Map();
    for (const row of tarifaRows) {
      if (!tarifasByPlantilla.has(row.plantilla_id)) {
        tarifasByPlantilla.set(row.plantilla_id, []);
      }
      tarifasByPlantilla.get(row.plantilla_id).push(row);
    }

    const today = todayIso();
    const byBroker = new Map();
    for (const row of plantillaRows) {
      if (!byBroker.has(row.broker_id)) byBroker.set(row.broker_id, []);
      byBroker
        .get(row.broker_id)
        .push(mapPlantilla(row, tarifasByPlantilla.get(row.id) || []));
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
    const parsed = normalizarMonedas(body);

    if (!brokerId && !brokerNombreRaw) {
      return res.status(400).json({ error: 'Selecciona un broker o ingresa su nombre' });
    }
    if (!vigenteDesde) {
      return res.status(400).json({ error: 'Fecha de vigencia invalida' });
    }
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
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
        `INSERT INTO plantillas (broker_id, nombre, version, vigente_desde)
         VALUES ($1, $2, $3, $4)
         RETURNING id, broker_id, nombre, version, vigente_desde`,
        [broker.id, nombre, version, vigenteDesde]
      );

      const tarifas = [];
      for (const item of parsed.monedas) {
        const insertedTarifa = await client.query(
          `INSERT INTO plantilla_monedas
             (plantilla_id, moneda, comision_compra_pct, comision_venta_pct,
              costo_operacion, impuesto_pct, costo_deposito, costo_retiro)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING moneda, comision_compra_pct, comision_venta_pct,
                     costo_operacion, impuesto_pct, costo_deposito, costo_retiro`,
          [
            inserted.rows[0].id,
            item.moneda,
            item.comision_compra_pct,
            item.comision_venta_pct,
            item.costo_operacion,
            item.impuesto_pct,
            item.costo_deposito,
            item.costo_retiro,
          ]
        );
        tarifas.push(insertedTarifa.rows[0]);
      }

      return { plantilla: mapPlantilla(inserted.rows[0], tarifas), broker };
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
