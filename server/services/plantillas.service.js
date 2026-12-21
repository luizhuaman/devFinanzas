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

function mapPlantillaMoneda(row) {
  if (!row) return null;
  return {
    moneda: row.moneda,
    comision_compra_pct: Number(row.comision_compra_pct || 0),
    comision_venta_pct: Number(row.comision_venta_pct || 0),
    costo_operacion: Number(row.costo_operacion || 0),
    impuesto_pct: Number(row.impuesto_pct || 0),
    costo_deposito: Number(row.costo_deposito || 0),
    costo_retiro: Number(row.costo_retiro || 0),
  };
}

function mapPlantilla(row, monedas = []) {
  if (!row) return null;
  return {
    id: row.id,
    broker_id: row.broker_id,
    nombre: row.nombre,
    version: Number(row.version),
    vigente_desde: formatDate(row.vigente_desde),
    monedas: monedas.map(mapPlantillaMoneda),
  };
}

async function resolverPlantilla(brokerId, fecha, moneda, client = null) {
  if (!brokerId) {
    const err = new Error('El portafolio no tiene un broker asignado');
    err.status = 400;
    throw err;
  }

  const runner = client || require('../config/db');
  const { rows } = await runner.query(
    `SELECT id, broker_id, nombre, version, vigente_desde
     FROM plantillas
     WHERE broker_id = $1 AND vigente_desde <= $2
     ORDER BY vigente_desde DESC, version DESC
     LIMIT 1`,
    [brokerId, fecha]
  );
  const plantilla = rows[0];
  if (!plantilla) {
    const err = new Error('No hay una plantilla vigente para el broker en la fecha seleccionada');
    err.status = 400;
    throw err;
  }

  const tarifaRes = await runner.query(
    `SELECT moneda, comision_compra_pct, comision_venta_pct,
            costo_operacion, impuesto_pct, costo_deposito, costo_retiro
     FROM plantilla_monedas
     WHERE plantilla_id = $1 AND moneda = $2`,
    [plantilla.id, moneda]
  );
  const tarifa = tarifaRes.rows[0];
  if (!tarifa) {
    const err = new Error(
      `La plantilla ${plantilla.nombre} no tiene configuracion para la moneda ${moneda}`
    );
    err.status = 400;
    throw err;
  }

  return {
    ...mapPlantilla(plantilla, [tarifa]),
    moneda: tarifa.moneda,
    comision_compra_pct: Number(tarifa.comision_compra_pct || 0),
    comision_venta_pct: Number(tarifa.comision_venta_pct || 0),
    costo_operacion: Number(tarifa.costo_operacion || 0),
    impuesto_pct: Number(tarifa.impuesto_pct || 0),
    costo_deposito: Number(tarifa.costo_deposito || 0),
    costo_retiro: Number(tarifa.costo_retiro || 0),
  };
}

module.exports = { resolverPlantilla, mapPlantilla, mapPlantillaMoneda, formatDate };
