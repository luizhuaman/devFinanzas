const express = require('express');
const { query, withTransaction } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { resolverPlantilla, mapPlantilla, formatDate } = require('../services/plantillas.service');

const router = express.Router();

const MONEDAS = ['PEN', 'USD'];

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function round4(value) {
  return Math.round(Number(value) * 10000) / 10000;
}

function normalizeDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  const str = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : null;
}

async function getPortafolio(id, userId, client = null) {
  const runner = client || { query };
  const { rows } = await runner.query(
    `SELECT p.id, p.nombre, p.descripcion, p.moneda_base, p.broker_id,
            b.nombre AS broker_nombre, p.created_at
     FROM portafolios p
     LEFT JOIN brokers b ON b.id = p.broker_id
     WHERE p.id = $1 AND p.usuario_id = $2`,
    [id, userId]
  );
  return rows[0] || null;
}

async function getSaldo(portafolioId, moneda, client = null) {
  const runner = client || { query };
  const { rows } = await runner.query(
    `WITH mov AS (
       SELECT COALESCE(SUM(
         CASE WHEN tipo = 'deposito' THEN monto - costo ELSE -(monto + costo) END
       ), 0) AS neto
       FROM movimientos_efectivo
       WHERE portafolio_id = $1 AND moneda = $2
     ),
     tx AS (
       SELECT COALESCE(SUM(
         CASE
           WHEN tipo = 'compra' THEN cantidad * precio_unitario + comision + costo_operacion + impuesto
           WHEN tipo = 'venta' THEN -(cantidad * precio_unitario - comision - costo_operacion - impuesto)
           WHEN tipo = 'dividendo' AND dividendo_tipo = 'efectivo' THEN -monto
           ELSE 0
         END
       ), 0) AS neto
       FROM transacciones
       WHERE portafolio_id = $1 AND moneda = $2
     )
     SELECT (mov.neto - tx.neto)::float8 AS saldo FROM mov, tx`,
    [portafolioId, moneda]
  );
  return Number(rows[0]?.saldo || 0);
}

async function getSaldos(portafolioId, client = null) {
  const saldos = {};
  for (const moneda of MONEDAS) {
    saldos[moneda] = await getSaldo(portafolioId, moneda, client);
  }
  return saldos;
}

async function getPosicionCantidad(portafolioId, activoId, client) {
  const { rows } = await client.query(
    `SELECT COALESCE(SUM(
       CASE
         WHEN tipo = 'compra' THEN cantidad
         WHEN tipo = 'venta' THEN -cantidad
         WHEN tipo = 'dividendo' AND dividendo_tipo = 'acciones' THEN cantidad
         ELSE 0
       END
     ), 0)::float8 AS cantidad
     FROM transacciones
     WHERE portafolio_id = $1 AND activo_id = $2`,
    [portafolioId, activoId]
  );
  return Number(rows[0]?.cantidad || 0);
}

async function brokerTienePlantillaCostos(brokerId) {
  const { rows } = await query(
    `SELECT 1
     FROM plantillas p
     WHERE p.broker_id = $1
       AND EXISTS (
         SELECT 1
         FROM plantilla_monedas pm
         WHERE pm.plantilla_id = p.id
       )
     LIMIT 1`,
    [brokerId]
  );
  return rows.length > 0;
}

async function getPlantillasBroker(brokerId) {
  if (!brokerId) return [];
  const { rows: plantillaRows } = await query(
    `SELECT id, broker_id, nombre, version, vigente_desde
     FROM plantillas
     WHERE broker_id = $1
     ORDER BY vigente_desde DESC, version DESC`,
    [brokerId]
  );
  if (plantillaRows.length === 0) return [];

  const ids = plantillaRows.map((row) => row.id);
  const { rows: tarifaRows } = await query(
    `SELECT plantilla_id, moneda, comision_compra_pct, comision_venta_pct,
            costo_operacion, impuesto_pct, costo_deposito, costo_retiro
     FROM plantilla_monedas
     WHERE plantilla_id = ANY($1::uuid[])
     ORDER BY moneda ASC`,
    [ids]
  );
  const byPlantilla = new Map();
  for (const row of tarifaRows) {
    if (!byPlantilla.has(row.plantilla_id)) byPlantilla.set(row.plantilla_id, []);
    byPlantilla.get(row.plantilla_id).push(row);
  }
  return plantillaRows.map((row) => mapPlantilla(row, byPlantilla.get(row.id) || []));
}

async function getDetalle(portafolioId) {
  const saldos = await getSaldos(portafolioId);

  const { rows: posiciones } = await query(
    `WITH latest AS (
       SELECT DISTINCT ON (activo_id) activo_id, precio_cierre
       FROM precios
       ORDER BY activo_id, fecha DESC
     ),
     pos AS (
       SELECT t.activo_id,
         SUM(CASE
           WHEN t.tipo = 'compra' THEN t.cantidad
           WHEN t.tipo = 'venta' THEN -t.cantidad
           WHEN t.tipo = 'dividendo' AND t.dividendo_tipo = 'acciones' THEN t.cantidad
           ELSE 0
         END) AS cantidad,
         SUM(CASE
           WHEN t.tipo = 'compra' THEN
             (t.cantidad * t.precio_unitario + t.comision + t.costo_operacion + t.impuesto)
           WHEN t.tipo = 'venta' THEN
             -(t.cantidad * t.precio_unitario - t.comision - t.costo_operacion - t.impuesto)
           ELSE 0
         END) AS costo
       FROM transacciones t
       WHERE t.portafolio_id = $1
       GROUP BY t.activo_id
     )
     SELECT a.id AS activo_id, a.simbolo, a.nombre, a.tipo, a.mercado, a.moneda,
            p.cantidad::float8 AS cantidad,
            p.costo::float8 AS costo,
            COALESCE(l.precio_cierre, 0)::float8 AS precio_actual,
            (p.cantidad * COALESCE(l.precio_cierre, 0))::float8 AS valor_actual
     FROM pos p
     JOIN activos a ON a.id = p.activo_id
     LEFT JOIN latest l ON l.activo_id = p.activo_id
     WHERE p.cantidad > 0
     ORDER BY valor_actual DESC`,
    [portafolioId]
  );

  const { rows: txRows } = await query(
    `SELECT t.id, t.tipo, t.fecha, t.cantidad::float8 AS cantidad,
            t.precio_unitario::float8 AS precio_unitario,
            t.comision::float8 AS comision,
            t.costo_operacion::float8 AS costo_operacion,
            t.impuesto::float8 AS impuesto,
            t.moneda, t.monto::float8 AS monto, t.dividendo_tipo, t.notas,
            t.plantilla_id, pl.nombre AS plantilla_nombre,
            t.created_at, a.simbolo, a.nombre AS activo_nombre
     FROM transacciones t
     JOIN activos a ON a.id = t.activo_id
     LEFT JOIN plantillas pl ON pl.id = t.plantilla_id
     WHERE t.portafolio_id = $1
     ORDER BY t.fecha DESC, t.created_at DESC`,
    [portafolioId]
  );

  const { rows: cashRows } = await query(
    `SELECT m.id, m.tipo, m.fecha, m.moneda, m.monto::float8 AS monto,
            m.costo::float8 AS costo, m.notas, m.plantilla_id,
            pl.nombre AS plantilla_nombre, m.created_at
     FROM movimientos_efectivo m
     LEFT JOIN plantillas pl ON pl.id = m.plantilla_id
     WHERE m.portafolio_id = $1
     ORDER BY m.fecha DESC, m.created_at DESC`,
    [portafolioId]
  );

  const dividendos = txRows
    .filter((row) => row.tipo === 'dividendo')
    .map((row) => ({
      id: row.id,
      simbolo: row.simbolo,
      activo_nombre: row.activo_nombre,
      dividendo_tipo: row.dividendo_tipo || 'efectivo',
      fecha: formatDate(row.fecha),
      cantidad: row.cantidad,
      monto: row.monto,
      moneda: row.moneda,
      notas: row.notas,
    }));

  const movimientosAcciones = txRows.map((row) => {
    let monto = 0;
    if (row.tipo === 'compra') {
      monto =
        row.cantidad * row.precio_unitario +
        row.comision +
        row.costo_operacion +
        row.impuesto;
    } else if (row.tipo === 'venta') {
      monto =
        row.cantidad * row.precio_unitario -
        row.comision -
        row.costo_operacion -
        row.impuesto;
    } else if (row.tipo === 'dividendo' && row.dividendo_tipo === 'efectivo') {
      monto = row.monto;
    }

    return {
      id: `tx-${row.id}`,
      origen: 'accion',
      tipo:
        row.tipo === 'dividendo'
          ? `dividendo_${row.dividendo_tipo || 'efectivo'}`
          : row.tipo,
      fecha: formatDate(row.fecha),
      simbolo: row.simbolo,
      activo_nombre: row.activo_nombre,
      cantidad: row.cantidad,
      precio_unitario: row.precio_unitario,
      comision: row.comision,
      costo_operacion: row.costo_operacion,
      impuesto: row.impuesto,
      monto,
      moneda: row.moneda,
      dividendo_tipo: row.dividendo_tipo,
      plantilla_nombre: row.plantilla_nombre || null,
      notas: row.notas,
      created_at: row.created_at,
    };
  });

  const movimientosEfectivo = cashRows.map((row) => ({
    id: `ef-${row.id}`,
    origen: 'efectivo',
    tipo: row.tipo,
    fecha: formatDate(row.fecha),
    simbolo: null,
    activo_nombre: null,
    cantidad: 0,
    precio_unitario: 0,
    comision: 0,
    costo_operacion: 0,
    impuesto: 0,
    monto: row.monto,
    costo: row.costo,
    moneda: row.moneda,
    plantilla_nombre: row.plantilla_nombre || null,
    notas: row.notas,
    created_at: row.created_at,
  }));

  const movimientos = [...movimientosAcciones, ...movimientosEfectivo].sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const valorAcciones = posiciones.reduce((sum, row) => sum + Number(row.valor_actual), 0);
  const costo = posiciones.reduce((sum, row) => sum + Number(row.costo), 0);
  const efectivoTotal = Number(saldos.USD || 0) + Number(saldos.PEN || 0);
  const valorTotal = valorAcciones + efectivoTotal;
  const pnl = valorAcciones - costo;
  const rentabilidad = costo > 0 ? (pnl / costo) * 100 : 0;

  const posicionesConParticipacion = posiciones.map((row) => ({
    ...row,
    participacion: valorTotal > 0 ? (Number(row.valor_actual) / valorTotal) * 100 : 0,
    pnl: Number(row.valor_actual) - Number(row.costo),
  }));

  const totalesPorMoneda = {};
  for (const moneda of MONEDAS) {
    const rows = posicionesConParticipacion.filter((row) => row.moneda === moneda);
    const valorAccionesMoneda = rows.reduce((sum, row) => sum + Number(row.valor_actual), 0);
    const costoMoneda = rows.reduce((sum, row) => sum + Number(row.costo), 0);
    const efectivoMoneda = Number(saldos[moneda] || 0);
    const pnlMoneda = valorAccionesMoneda - costoMoneda;
    totalesPorMoneda[moneda] = {
      moneda,
      valor_acciones: valorAccionesMoneda,
      efectivo: efectivoMoneda,
      valor_actual: valorAccionesMoneda + efectivoMoneda,
      costo: costoMoneda,
      pnl: pnlMoneda,
      rentabilidad_pct: costoMoneda > 0 ? (pnlMoneda / costoMoneda) * 100 : 0,
    };
  }

  return {
    saldos,
    posiciones: posicionesConParticipacion,
    movimientos,
    dividendos,
    totales: {
      valor_acciones: valorAcciones,
      valor_actual: valorAcciones,
      efectivo: efectivoTotal,
      costo,
      pnl,
      rentabilidad_pct: rentabilidad,
    },
    totales_por_moneda: totalesPorMoneda,
  };
}

router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.descripcion, p.moneda_base, p.created_at,
              p.broker_id, b.nombre AS broker_nombre,
              COUNT(t.id)::int AS transacciones,
              COALESCE(m.monedas, ARRAY[]::text[]) AS monedas
       FROM portafolios p
       LEFT JOIN brokers b ON b.id = p.broker_id
       LEFT JOIN transacciones t ON t.portafolio_id = p.id
       LEFT JOIN LATERAL (
         SELECT ARRAY_AGG(DISTINCT a.moneda::text ORDER BY a.moneda::text) AS monedas
         FROM (
           SELECT t2.activo_id
           FROM transacciones t2
           WHERE t2.portafolio_id = p.id
           GROUP BY t2.activo_id
           HAVING SUM(
             CASE
               WHEN t2.tipo = 'compra' THEN t2.cantidad
               WHEN t2.tipo = 'venta' THEN -t2.cantidad
               WHEN t2.tipo = 'dividendo' AND t2.dividendo_tipo = 'acciones' THEN t2.cantidad
               ELSE 0
             END
           ) > 0
         ) pos
         JOIN activos a ON a.id = pos.activo_id
         WHERE a.moneda IN ('PEN', 'USD')
       ) m ON true
       WHERE p.usuario_id = $1
       GROUP BY p.id, b.nombre, m.monedas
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
    const { nombre, descripcion, moneda_base, broker_id } = req.body || {};
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre del portafolio es obligatorio' });
    }

    const brokerId = broker_id ? String(broker_id) : null;
    if (!brokerId) {
      return res.status(400).json({ error: 'Selecciona un broker con una plantilla creada' });
    }
    const brokerRes = await query('SELECT id FROM brokers WHERE id = $1', [brokerId]);
    if (brokerRes.rowCount === 0) {
      return res.status(400).json({ error: 'Broker no encontrado' });
    }
    if (!(await brokerTienePlantillaCostos(brokerId))) {
      return res.status(400).json({
        error: 'El broker seleccionado no tiene una plantilla con costos configurados',
      });
    }

    const moneda = String(moneda_base || 'USD').slice(0, 3).toUpperCase();
    const { rows } = await query(
      `INSERT INTO portafolios (usuario_id, nombre, descripcion, moneda_base, broker_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nombre, descripcion, moneda_base, broker_id, created_at`,
      [req.user.id, String(nombre).trim(), descripcion || null, moneda, brokerId]
    );

    return res.status(201).json({ portafolio: rows[0] });
  } catch (err) {
    console.error('portafolios create error', err);
    return res.status(500).json({ error: 'Error al crear portafolio' });
  }
});

router.patch('/:id', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }

    const body = req.body || {};
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    if (!has('broker_id') && !has('nombre') && !has('descripcion')) {
      return res.status(400).json({ error: 'Nada que actualizar' });
    }

    let nombre = portafolio.nombre;
    if (has('nombre')) {
      nombre = String(body.nombre || '').trim();
      if (!nombre) {
        return res.status(400).json({ error: 'El nombre del portafolio es obligatorio' });
      }
    }

    let descripcion = portafolio.descripcion;
    if (has('descripcion')) {
      descripcion = body.descripcion ? String(body.descripcion).trim() : null;
    }

    let brokerId = portafolio.broker_id;
    if (has('broker_id')) {
      brokerId = body.broker_id ? String(body.broker_id) : null;
      if (!brokerId) {
        return res.status(400).json({ error: 'Selecciona un broker con una plantilla creada' });
      }
      const brokerRes = await query('SELECT id FROM brokers WHERE id = $1', [brokerId]);
      if (brokerRes.rowCount === 0) {
        return res.status(400).json({ error: 'Broker no encontrado' });
      }
      if (!(await brokerTienePlantillaCostos(brokerId))) {
        return res.status(400).json({
          error: 'El broker seleccionado no tiene una plantilla con costos configurados',
        });
      }
    }

    const { rows } = await query(
      `UPDATE portafolios SET nombre = $1, descripcion = $2, broker_id = $3
       WHERE id = $4 AND usuario_id = $5
       RETURNING id, nombre, descripcion, moneda_base, broker_id, created_at`,
      [nombre, descripcion, brokerId, portafolio.id, req.user.id]
    );

    return res.json({ portafolio: rows[0] });
  } catch (err) {
    console.error('portafolios patch error', err);
    return res.status(500).json({ error: 'Error al actualizar portafolio' });
  }
});

router.delete('/:id', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }
    await query('DELETE FROM portafolios WHERE id = $1 AND usuario_id = $2', [
      portafolio.id,
      req.user.id,
    ]);
    return res.status(204).end();
  } catch (err) {
    console.error('portafolios delete error', err);
    return res.status(500).json({ error: 'Error al eliminar portafolio' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }
    const detalle = await getDetalle(portafolio.id);
    const broker = portafolio.broker_id
      ? { id: portafolio.broker_id, nombre: portafolio.broker_nombre }
      : null;
    const plantillas = await getPlantillasBroker(portafolio.broker_id);
    return res.json({ portafolio, broker, plantillas, ...detalle });
  } catch (err) {
    console.error('portafolios detail error', err);
    return res.status(500).json({ error: 'Error al obtener el portafolio' });
  }
});

router.post('/:id/transacciones', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }

    const body = req.body || {};
    const tipo = String(body.tipo || '').toLowerCase();
    const activoId = body.activo_id;
    const fecha = normalizeDate(body.fecha);
    const cantidad = toNumber(body.cantidad);
    const precio = toNumber(body.precio_unitario);
    const usarEfectivo = String(body.usarEfectivo || 'disponible').toLowerCase();
    const montoFondo = body.montoFondo === undefined ? NaN : toNumber(body.montoFondo);

    if (!['compra', 'venta'].includes(tipo)) {
      return res.status(400).json({ error: 'Tipo de movimiento invalido' });
    }
    if (!fecha) {
      return res.status(400).json({ error: 'Fecha invalida' });
    }
    if (!(cantidad > 0)) {
      return res.status(400).json({ error: 'La cantidad debe ser mayor a 0' });
    }
    if (!(precio >= 0)) {
      return res.status(400).json({ error: 'El precio no puede ser negativo' });
    }
    if (!activoId) {
      return res.status(400).json({ error: 'Selecciona una empresa/accion' });
    }

    const activoRes = await query(
      'SELECT id, simbolo, nombre, moneda FROM activos WHERE id = $1',
      [activoId]
    );
    const activo = activoRes.rows[0];
    if (!activo) {
      return res.status(404).json({ error: 'Activo no encontrado' });
    }

    const moneda = activo.moneda || 'USD';

    const outcome = await withTransaction(async (client) => {
      const plantilla = await resolverPlantilla(portafolio.broker_id, fecha, moneda, client);
      const pct =
        tipo === 'compra' ? plantilla.comision_compra_pct : plantilla.comision_venta_pct;
      const importe = cantidad * precio;
      const comision = round4(importe * (pct / 100));
      const costoOperacion = round4(Number(plantilla.costo_operacion || 0));
      const impuesto = round4(importe * (Number(plantilla.impuesto_pct || 0) / 100));
      let saldo = await getSaldo(portafolio.id, moneda, client);

      if (tipo === 'compra') {
        if (usarEfectivo === 'nuevo_fondo') {
          const costoDeposito = Number(plantilla.costo_deposito || 0);
          if (!(montoFondo > costoDeposito)) {
            const err = new Error(
              `El monto del fondo debe ser mayor al costo de deposito (${costoDeposito.toFixed(2)} ${plantilla.moneda})`
            );
            err.status = 400;
            throw err;
          }
          await client.query(
            `INSERT INTO movimientos_efectivo
               (portafolio_id, tipo, moneda, monto, fecha, notas, costo, plantilla_id)
             VALUES ($1, 'deposito', $2, $3, $4, $5, $6, $7)`,
            [
              portafolio.id,
              moneda,
              montoFondo,
              fecha,
              'Fondo para compra de acciones',
              costoDeposito,
              plantilla.id,
            ]
          );
          saldo += montoFondo - costoDeposito;
        }

        const costoTotal = cantidad * precio + comision + costoOperacion + impuesto;
        if (saldo + 1e-6 < costoTotal) {
          const err = new Error(
            `Efectivo disponible insuficiente en ${moneda} (disponible: ${saldo.toFixed(2)})`
          );
          err.status = 400;
          throw err;
        }
      } else {
        const posicion = await getPosicionCantidad(portafolio.id, activoId, client);
        if (cantidad > posicion + 1e-9) {
          const err = new Error(
            `No tienes suficientes acciones para vender (disponibles: ${posicion})`
          );
          err.status = 400;
          throw err;
        }
      }

      const { rows } = await client.query(
        `INSERT INTO transacciones
           (portafolio_id, activo_id, tipo, fecha, cantidad, precio_unitario, comision,
            costo_operacion, impuesto, moneda, tipo_cambio, notas, plantilla_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12)
         RETURNING id, tipo, fecha, cantidad::float8 AS cantidad,
                   precio_unitario::float8 AS precio_unitario,
                   comision::float8 AS comision,
                   costo_operacion::float8 AS costo_operacion,
                   impuesto::float8 AS impuesto,
                   moneda, notas, plantilla_id`,
        [
          portafolio.id,
          activoId,
          tipo,
          fecha,
          cantidad,
          precio,
          comision,
          costoOperacion,
          impuesto,
          moneda,
          body.notas || null,
          plantilla.id,
        ]
      );

      return {
        ...rows[0],
        plantilla_nombre: plantilla.nombre,
        comision_pct: pct,
        impuesto_pct: Number(plantilla.impuesto_pct || 0),
      };
    });

    const saldos = await getSaldos(portafolio.id);
    return res.status(201).json({ transaccion: outcome, saldos });
  } catch (err) {
    if (err.status === 400) {
      return res.status(400).json({ error: err.message });
    }
    if (err.status === 404) {
      return res.status(404).json({ error: err.message });
    }
    console.error('portafolios transaccion error', err);
    return res.status(500).json({ error: 'Error al registrar el movimiento' });
  }
});

router.post('/:id/efectivo', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }

    const body = req.body || {};
    const tipo = String(body.tipo || '').toLowerCase();
    const fecha = normalizeDate(body.fecha);
    const moneda = String(body.moneda || 'USD').toUpperCase();
    const monto = toNumber(body.monto);

    if (!['deposito', 'retiro'].includes(tipo)) {
      return res.status(400).json({ error: 'Tipo de movimiento invalido' });
    }
    if (!fecha) {
      return res.status(400).json({ error: 'Fecha invalida' });
    }
    if (!MONEDAS.includes(moneda)) {
      return res.status(400).json({ error: 'Moneda invalida (PEN o USD)' });
    }
    if (!(monto > 0)) {
      return res.status(400).json({ error: 'El monto debe ser mayor a 0' });
    }

    const outcome = await withTransaction(async (client) => {
      const plantilla = await resolverPlantilla(portafolio.broker_id, fecha, moneda, client);
      const costo = Number(
        tipo === 'deposito' ? plantilla.costo_deposito : plantilla.costo_retiro
      ) || 0;

      if (tipo === 'deposito') {
        if (!(monto > costo)) {
          const err = new Error(
            `El monto debe ser mayor al costo de deposito (${costo.toFixed(2)} ${plantilla.moneda})`
          );
          err.status = 400;
          throw err;
        }
      } else {
        const saldo = await getSaldo(portafolio.id, moneda, client);
        if (monto + costo > saldo + 1e-6) {
          const err = new Error(
            `Saldo insuficiente en ${moneda} para retirar (monto + costo: ${(monto + costo).toFixed(2)}, disponible: ${saldo.toFixed(2)})`
          );
          err.status = 400;
          throw err;
        }
      }

      const { rows } = await client.query(
        `INSERT INTO movimientos_efectivo
           (portafolio_id, tipo, moneda, monto, fecha, notas, costo, plantilla_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, tipo, fecha, moneda, monto::float8 AS monto,
                   costo::float8 AS costo, notas, plantilla_id`,
        [portafolio.id, tipo, moneda, monto, fecha, body.notas || null, costo, plantilla.id]
      );
      return { ...rows[0], plantilla_nombre: plantilla.nombre };
    });

    const saldos = await getSaldos(portafolio.id);
    return res.status(201).json({ movimiento: outcome, saldos });
  } catch (err) {
    if (err.status === 400) {
      return res.status(400).json({ error: err.message });
    }
    if (err.status === 404) {
      return res.status(404).json({ error: err.message });
    }
    console.error('portafolios efectivo error', err);
    return res.status(500).json({ error: 'Error al registrar el efectivo' });
  }
});

router.post('/:id/dividendos', authenticate, async (req, res) => {
  try {
    const portafolio = await getPortafolio(req.params.id, req.user.id);
    if (!portafolio) {
      return res.status(404).json({ error: 'Portafolio no encontrado' });
    }

    const body = req.body || {};
    const dividendoTipo = String(body.dividendo_tipo || '').toLowerCase();
    const fecha = normalizeDate(body.fecha);
    const activoId = body.activo_id;

    if (!['acciones', 'efectivo'].includes(dividendoTipo)) {
      return res.status(400).json({ error: 'Tipo de dividendo invalido' });
    }
    if (!fecha) {
      return res.status(400).json({ error: 'Fecha invalida' });
    }
    if (!activoId) {
      return res.status(400).json({ error: 'Selecciona una empresa/accion' });
    }

    const activoRes = await query(
      'SELECT id, simbolo, nombre, moneda FROM activos WHERE id = $1',
      [activoId]
    );
    const activo = activoRes.rows[0];
    if (!activo) {
      return res.status(404).json({ error: 'Activo no encontrado' });
    }

    let cantidad = 0;
    let monto = 0;
    let moneda = activo.moneda || 'USD';

    if (dividendoTipo === 'acciones') {
      cantidad = toNumber(body.cantidad);
      if (!(cantidad > 0)) {
        return res.status(400).json({ error: 'La cantidad de acciones debe ser mayor a 0' });
      }
    } else {
      monto = toNumber(body.monto);
      moneda = String(body.moneda || moneda).toUpperCase();
      if (!(monto > 0)) {
        return res.status(400).json({ error: 'El monto debe ser mayor a 0' });
      }
      if (!MONEDAS.includes(moneda)) {
        return res.status(400).json({ error: 'Moneda invalida (PEN o USD)' });
      }
    }

    const { rows } = await query(
      `INSERT INTO transacciones
         (portafolio_id, activo_id, tipo, dividendo_tipo, fecha, cantidad,
          precio_unitario, comision, moneda, tipo_cambio, monto, notas)
       VALUES ($1, $2, 'dividendo', $3, $4, $5, 0, 0, $6, 1, $7, $8)
       RETURNING id, tipo, dividendo_tipo, fecha, cantidad::float8 AS cantidad,
                 monto::float8 AS monto, moneda, notas`,
      [portafolio.id, activoId, dividendoTipo, fecha, cantidad, moneda, monto, body.notas || null]
    );

    const saldos = await getSaldos(portafolio.id);
    return res.status(201).json({ dividendo: rows[0], saldos });
  } catch (err) {
    console.error('portafolios dividendo error', err);
    return res.status(500).json({ error: 'Error al registrar el dividendo' });
  }
});

module.exports = router;
