const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const MONEDAS = ['PEN', 'USD'];
const PERIODOS = ['semana', 'mes', 'ano', 'total'];

function formatDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function todayIso() {
  return formatDate(new Date());
}

function shiftDate(dateStr, days) {
  const date = new Date(`${dateStr}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDays(start, end) {
  const a = new Date(`${start}T12:00:00Z`).getTime();
  const b = new Date(`${end}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

router.get('/', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const periodoRaw = String(req.query.periodo || 'mes').toLowerCase();
    const periodo = PERIODOS.includes(periodoRaw) ? periodoRaw : 'mes';
    const monedaRaw = String(req.query.moneda || 'USD').toUpperCase();
    const moneda = MONEDAS.includes(monedaRaw) ? monedaRaw : 'USD';

    const [pfsRes, txRes, cashRes, pricesRes] = await Promise.all([
      query(
        `SELECT p.id, p.nombre, p.moneda_base, p.broker_id, b.nombre AS broker_nombre
         FROM portafolios p
         LEFT JOIN brokers b ON b.id = p.broker_id
         WHERE p.usuario_id = $1
         ORDER BY p.created_at ASC`,
        [userId]
      ),
      query(
        `SELECT t.portafolio_id, t.activo_id, t.tipo, t.dividendo_tipo, t.fecha,
                t.cantidad::float8 AS cantidad,
                t.precio_unitario::float8 AS precio_unitario,
                t.comision::float8 AS comision,
                t.costo_operacion::float8 AS costo_operacion,
                t.impuesto::float8 AS impuesto,
                t.monto::float8 AS monto, t.moneda,
                a.simbolo, a.nombre AS activo_nombre, a.tipo AS activo_tipo,
                a.mercado, a.moneda AS activo_moneda
         FROM transacciones t
         JOIN activos a ON a.id = t.activo_id
         JOIN portafolios p ON p.id = t.portafolio_id
         WHERE p.usuario_id = $1
         ORDER BY t.fecha ASC, t.created_at ASC`,
        [userId]
      ),
      query(
        `SELECT m.portafolio_id, m.tipo, m.fecha, m.moneda,
                m.monto::float8 AS monto, m.costo::float8 AS costo
         FROM movimientos_efectivo m
         JOIN portafolios p ON p.id = m.portafolio_id
         WHERE p.usuario_id = $1
         ORDER BY m.fecha ASC, m.created_at ASC`,
        [userId]
      ),
      query(
        `SELECT activo_id, fecha, precio_cierre::float8 AS precio
         FROM precios
         ORDER BY activo_id ASC, fecha ASC`
      ),
    ]);

    const pfs = pfsRes.rows;
    const txs = txRes.rows.map((row) => ({ ...row, fecha: formatDate(row.fecha) }));
    const cashRows = cashRes.rows.map((row) => ({ ...row, fecha: formatDate(row.fecha) }));

    const pricesByAsset = new Map();
    const latestPrice = new Map();
    for (const row of pricesRes.rows) {
      const fecha = formatDate(row.fecha);
      if (!pricesByAsset.has(row.activo_id)) pricesByAsset.set(row.activo_id, []);
      pricesByAsset.get(row.activo_id).push({ fecha, precio: Number(row.precio) });
      latestPrice.set(row.activo_id, Number(row.precio));
    }

    function priceAt(activoId, date) {
      const list = pricesByAsset.get(activoId) || [];
      let found = null;
      for (const item of list) {
        if (item.fecha <= date) found = item.precio;
        else break;
      }
      if (found === null && list.length > 0) found = list[0].precio;
      return found ?? 0;
    }

    // Posiciones actuales por portafolio + activo
    const posMap = new Map();
    for (const tx of txs) {
      const key = `${tx.portafolio_id}|${tx.activo_id}`;
      if (!posMap.has(key)) {
        posMap.set(key, {
          portfolio_id: tx.portafolio_id,
          activo_id: tx.activo_id,
          simbolo: tx.simbolo,
          nombre: tx.activo_nombre,
          tipo: tx.activo_tipo,
          mercado: tx.mercado,
          moneda: tx.activo_moneda || tx.moneda || 'USD',
          cantidad: 0,
          costo: 0,
        });
      }
      const pos = posMap.get(key);
      if (tx.tipo === 'compra') {
        pos.cantidad += Number(tx.cantidad);
        pos.costo +=
          Number(tx.cantidad) * Number(tx.precio_unitario) +
          Number(tx.comision) +
          Number(tx.costo_operacion) +
          Number(tx.impuesto);
      } else if (tx.tipo === 'venta') {
        pos.cantidad -= Number(tx.cantidad);
        pos.costo -=
          Number(tx.cantidad) * Number(tx.precio_unitario) -
          Number(tx.comision) -
          Number(tx.costo_operacion) -
          Number(tx.impuesto);
      } else if (tx.tipo === 'dividendo' && tx.dividendo_tipo === 'acciones') {
        pos.cantidad += Number(tx.cantidad);
      }
    }

    const distribucion = [];
    for (const pos of posMap.values()) {
      if (pos.cantidad <= 1e-9) continue;
      const precioActual = latestPrice.get(pos.activo_id) ?? 0;
      const valorActual = pos.cantidad * precioActual;
      distribucion.push({
        portfolio_id: pos.portfolio_id,
        simbolo: pos.simbolo,
        nombre: pos.nombre,
        tipo: pos.tipo,
        mercado: pos.mercado,
        moneda: pos.moneda,
        cantidad: pos.cantidad,
        costo: pos.costo,
        precio_actual: precioActual,
        valor_actual: valorActual,
        pnl: valorActual - pos.costo,
      });
    }
    distribucion.sort((a, b) => b.valor_actual - a.valor_actual);

    // Saldos de efectivo por portafolio + moneda
    const cashMap = new Map();
    for (const row of cashRows) {
      const key = `${row.portafolio_id}|${row.moneda}`;
      const saldo = cashMap.get(key) || 0;
      cashMap.set(
        key,
        saldo + (row.tipo === 'deposito' ? row.monto - row.costo : -(row.monto + row.costo))
      );
    }
    for (const tx of txs) {
      const cur = tx.moneda || 'USD';
      const key = `${tx.portafolio_id}|${cur}`;
      const saldo = cashMap.get(key) || 0;
      if (tx.tipo === 'compra') {
        cashMap.set(
          key,
          saldo -
            (tx.cantidad * tx.precio_unitario + tx.comision + tx.costo_operacion + tx.impuesto)
        );
      } else if (tx.tipo === 'venta') {
        cashMap.set(
          key,
          saldo +
            (tx.cantidad * tx.precio_unitario - tx.comision - tx.costo_operacion - tx.impuesto)
        );
      } else if (tx.tipo === 'dividendo' && tx.dividendo_tipo === 'efectivo') {
        cashMap.set(key, saldo + Number(tx.monto));
      }
    }

    // Resumen por portafolio + moneda
    const resumenMap = new Map();
    function resumenEntry(portfolioId, cur) {
      const key = `${portfolioId}|${cur}`;
      if (!resumenMap.has(key)) {
        resumenMap.set(key, {
          portfolio_id: portfolioId,
          moneda: cur,
          valor_acciones: 0,
          costo: 0,
          efectivo: 0,
        });
      }
      return resumenMap.get(key);
    }
    for (const row of distribucion) {
      const entry = resumenEntry(row.portfolio_id, row.moneda);
      entry.valor_acciones += row.valor_actual;
      entry.costo += row.costo;
    }
    for (const [key, saldo] of cashMap.entries()) {
      const [portfolioId, cur] = key.split('|');
      resumenEntry(portfolioId, cur).efectivo = saldo;
    }

    function emptyCurrencySummary(cur) {
      return {
        moneda: cur,
        valor_acciones: 0,
        efectivo: 0,
        valor_actual: 0,
        costo: 0,
        ganancia: 0,
        rentabilidad_pct: 0,
        portafolios: 0,
      };
    }
    function addToSummary(target, entry) {
      target.valor_acciones += entry.valor_acciones;
      target.efectivo += entry.efectivo;
      target.costo += entry.costo;
    }
    function finalizeSummary(target) {
      target.valor_actual = target.valor_acciones + target.efectivo;
      target.ganancia = target.valor_acciones - target.costo;
      target.rentabilidad_pct = target.costo > 0 ? (target.ganancia / target.costo) * 100 : 0;
      return target;
    }

    const porMoneda = MONEDAS.map((cur) => {
      const summary = emptyCurrencySummary(cur);
      const pfSet = new Set();
      for (const entry of resumenMap.values()) {
        if (entry.moneda !== cur) continue;
        addToSummary(summary, entry);
        pfSet.add(entry.portfolio_id);
      }
      summary.portafolios = pfSet.size;
      return finalizeSummary(summary);
    });

    const brokerGroups = new Map();
    for (const pf of pfs) {
      const key = pf.broker_id || 'sin-broker';
      if (!brokerGroups.has(key)) {
        brokerGroups.set(key, {
          broker_id: pf.broker_id || null,
          broker_nombre: pf.broker_id ? pf.broker_nombre || 'Broker' : 'Sin broker',
          portafolios: [],
        });
      }
      brokerGroups.get(key).portafolios.push(pf);
    }

    const porBroker = [...brokerGroups.values()].map((group) => {
      const pfIds = new Set(group.portafolios.map((pf) => pf.id));
      const monedas = MONEDAS.map((cur) => {
        const summary = emptyCurrencySummary(cur);
        for (const entry of resumenMap.values()) {
          if (entry.moneda !== cur || !pfIds.has(entry.portfolio_id)) continue;
          addToSummary(summary, entry);
        }
        finalizeSummary(summary);
        return summary;
      }).filter((summary) => summary.valor_actual !== 0 || summary.costo !== 0 || summary.efectivo !== 0);
      return {
        broker_id: group.broker_id,
        broker_nombre: group.broker_nombre,
        portafolios: group.portafolios.map((pf) => ({
          id: pf.id,
          nombre: pf.nombre,
          moneda_base: pf.moneda_base,
        })),
        monedas,
      };
    });

    // Historial + TWR para la moneda y periodo seleccionados
    const txsCurrency = txs.filter(
      (tx) => (tx.activo_moneda || tx.moneda || 'USD') === moneda
    );
    const cashCurrency = cashRows.filter((row) => row.moneda === moneda);

    const eventDates = [
      ...txsCurrency.map((tx) => tx.fecha),
      ...cashCurrency.map((row) => row.fecha),
    ].filter(Boolean);
    const earliest = eventDates.length ? eventDates.sort()[0] : todayIso();
    const today = todayIso();

    let startDate = today;
    if (periodo === 'semana') startDate = shiftDate(today, -6);
    else if (periodo === 'mes') startDate = shiftDate(today, -29);
    else if (periodo === 'ano') startDate = shiftDate(today, -364);
    else startDate = earliest > today ? today : earliest;

    const totalDays = Math.max(diffDays(startDate, today), 0);
    const step =
      periodo === 'semana' || periodo === 'mes'
        ? 1
        : periodo === 'ano'
          ? 3
          : Math.max(1, Math.ceil(totalDays / 180));

    const dates = [];
    for (let d = startDate; d < today; d = shiftDate(d, step)) dates.push(d);
    if (dates.length === 0 || dates[dates.length - 1] !== today) dates.push(today);

    const historial = [];
    let prevValor = null;
    let twrFactor = 1;

    for (const date of dates) {
      const qty = new Map();
      let cashVal = 0;

      for (const tx of txsCurrency) {
        if (tx.fecha > date) continue;
        if (tx.tipo === 'compra') {
          qty.set(tx.activo_id, (qty.get(tx.activo_id) || 0) + Number(tx.cantidad));
          if ((tx.moneda || 'USD') === moneda) {
            cashVal -=
              Number(tx.cantidad) * Number(tx.precio_unitario) +
              Number(tx.comision) +
              Number(tx.costo_operacion) +
              Number(tx.impuesto);
          }
        } else if (tx.tipo === 'venta') {
          qty.set(tx.activo_id, (qty.get(tx.activo_id) || 0) - Number(tx.cantidad));
          if ((tx.moneda || 'USD') === moneda) {
            cashVal +=
              Number(tx.cantidad) * Number(tx.precio_unitario) -
              Number(tx.comision) -
              Number(tx.costo_operacion) -
              Number(tx.impuesto);
          }
        } else if (tx.tipo === 'dividendo' && tx.dividendo_tipo === 'acciones') {
          qty.set(tx.activo_id, (qty.get(tx.activo_id) || 0) + Number(tx.cantidad));
        } else if (
          tx.tipo === 'dividendo' &&
          tx.dividendo_tipo === 'efectivo' &&
          (tx.moneda || 'USD') === moneda
        ) {
          cashVal += Number(tx.monto);
        }
      }

      for (const row of cashCurrency) {
        if (row.fecha > date) continue;
        cashVal += row.tipo === 'deposito' ? row.monto - row.costo : -(row.monto + row.costo);
      }

      let valorAcciones = 0;
      for (const [activoId, cantidad] of qty.entries()) {
        if (cantidad <= 1e-9) continue;
        valorAcciones += cantidad * priceAt(activoId, date);
      }

      const valor = valorAcciones + cashVal;
      const flujo = cashCurrency
        .filter((row) => row.fecha === date)
        .reduce((sum, row) => sum + (row.tipo === 'deposito' ? row.monto : -row.monto), 0);

      if (prevValor !== null && prevValor > 1e-9) {
        const r = (valor - flujo) / prevValor - 1;
        if (Number.isFinite(r)) twrFactor *= 1 + r;
      }
      prevValor = valor;
      historial.push({ fecha: date, valor, flujo });
    }

    const valorActualHist = historial.length ? historial[historial.length - 1].valor : 0;
    const inversionNeta = cashCurrency.reduce(
      (sum, row) => sum + (row.tipo === 'deposito' ? row.monto : -row.monto),
      0
    );
    const gananciaAprox = valorActualHist - inversionNeta;
    const resumenPeriodo = {
      valor_actual: valorActualHist,
      inversion: inversionNeta,
      ganancia_aprox: gananciaAprox,
      rendimiento_pct: inversionNeta > 0 ? (gananciaAprox / inversionNeta) * 100 : 0,
      twr_pct: (twrFactor - 1) * 100,
    };

    const totalValor = porMoneda.reduce((sum, item) => sum + item.valor_actual, 0);
    const totalCosto = porMoneda.reduce((sum, item) => sum + item.costo, 0);
    const totalPnl = porMoneda.reduce((sum, item) => sum + item.ganancia, 0);

    return res.json({
      kpis: {
        portafolios: pfs.length,
        transacciones: txs.length,
        posiciones: distribucion.length,
        valor_actual: totalValor,
        costo: totalCosto,
        pnl: totalPnl,
        rentabilidad_pct: totalCosto > 0 ? (totalPnl / totalCosto) * 100 : 0,
      },
      por_moneda: porMoneda,
      por_broker: porBroker,
      distribucion,
      historial,
      resumen_periodo: resumenPeriodo,
      periodo,
      moneda,
    });
  } catch (err) {
    console.error('dashboard error', err);
    return res.status(500).json({ error: 'Error al calcular el panel' });
  }
});

module.exports = router;
