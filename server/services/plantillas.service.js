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

function mapPlantilla(row) {
  if (!row) return null;
  return {
    id: row.id,
    broker_id: row.broker_id,
    nombre: row.nombre,
    version: Number(row.version),
    vigente_desde: formatDate(row.vigente_desde),
    comision_compra_pct: Number(row.comision_compra_pct || 0),
    comision_venta_pct: Number(row.comision_venta_pct || 0),
    costo_deposito: Number(row.costo_deposito || 0),
    costo_retiro: Number(row.costo_retiro || 0),
    moneda: row.moneda,
  };
}

async function resolverPlantilla(brokerId, fecha, client = null) {
  if (!brokerId) {
    const err = new Error('El portafolio no tiene un broker asignado');
    err.status = 400;
    throw err;
  }

  const runner = client || require('../config/db');
  const { rows } = await runner.query(
    `SELECT id, broker_id, nombre, version, vigente_desde,
            comision_compra_pct, comision_venta_pct, costo_deposito, costo_retiro, moneda
     FROM plantillas
     WHERE broker_id = $1 AND vigente_desde <= $2
     ORDER BY vigente_desde DESC, version DESC
     LIMIT 1`,
    [brokerId, fecha]
  );

  if (!rows[0]) {
    const err = new Error('No hay una plantilla vigente para el broker en la fecha seleccionada');
    err.status = 400;
    throw err;
  }

  return mapPlantilla(rows[0]);
}

module.exports = { resolverPlantilla, mapPlantilla, formatDate };
