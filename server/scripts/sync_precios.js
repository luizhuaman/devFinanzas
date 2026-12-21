require('dotenv').config();
const { pool, query } = require('../config/db');
const { getCotizaciones } = require('../services/mercado.service');

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

async function main() {
  const { rows: activos } = await query(
    'SELECT id, simbolo, nombre, mercado, bolsa, moneda FROM activos ORDER BY simbolo'
  );
  const grupos = { nyse: [], bvl: [] };
  for (const activo of activos) {
    const mercado = activo.bolsa && activo.bolsa.toUpperCase() === 'BVL' ? 'bvl' : 'nyse';
    grupos[mercado].push(activo);
  }

  let updated = 0;
  for (const mercado of ['nyse', 'bvl']) {
    if (grupos[mercado].length === 0) continue;
    try {
      const result = await getCotizaciones(mercado, grupos[mercado]);
      for (const quote of result.simbolos) {
        const activo = grupos[mercado].find((item) => item.simbolo === quote.simbolo);
        if (!activo) continue;
        await query(
          `INSERT INTO precios (activo_id, fecha, precio_cierre, moneda)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (activo_id, fecha) DO UPDATE SET
             precio_cierre = EXCLUDED.precio_cierre,
             moneda = EXCLUDED.moneda`,
          [activo.id, todayIso(), quote.ultimo, quote.moneda || activo.moneda]
        );
        console.log(`${quote.simbolo}: ${quote.ultimo} ${quote.moneda || activo.moneda}`);
        updated += 1;
      }
    } catch (err) {
      console.error(`No se pudo actualizar ${mercado}: ${err.message}`);
    }
  }
  console.log(`Precios actualizados: ${updated}`);
}

main()
  .catch((err) => {
    console.error('Sync precios failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
