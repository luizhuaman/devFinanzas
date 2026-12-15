require('dotenv').config();
const { pool, query } = require('../config/db');

async function main() {
  const { rows: portafolios } = await query(
    `SELECT p.id, p.nombre,
            EXISTS (SELECT 1 FROM movimientos_efectivo m WHERE m.portafolio_id = p.id) AS tiene_efectivo
     FROM portafolios p`
  );

  let inserted = 0;
  for (const p of portafolios) {
    if (p.tiene_efectivo) continue;

    const { rows: costos } = await query(
      `SELECT moneda,
              COALESCE(SUM(CASE WHEN tipo = 'compra' THEN cantidad * precio_unitario + comision ELSE 0 END), 0)::float8 AS compras
       FROM transacciones
       WHERE portafolio_id = $1
       GROUP BY moneda`,
      [p.id]
    );

    if (costos.length === 0) {
      await query(
        `INSERT INTO movimientos_efectivo (portafolio_id, tipo, moneda, monto, fecha, notas)
         VALUES ($1, 'deposito', 'USD', 10000, CURRENT_DATE, 'Fondo inicial')`,
        [p.id]
      );
      inserted += 1;
      continue;
    }

    for (const row of costos) {
      const monto = row.compras > 10000 ? row.compras : 10000;
      await query(
        `INSERT INTO movimientos_efectivo (portafolio_id, tipo, moneda, monto, fecha, notas)
         VALUES ($1, 'deposito', $2, $3, CURRENT_DATE, 'Fondo inicial')`,
        [p.id, row.moneda, monto]
      );
      inserted += 1;
    }
  }

  console.log(`Backfill efectivo complete. Depositos insertados: ${inserted}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Backfill efectivo failed:', err.message);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
