require('dotenv').config();
const { pool, query } = require('../config/db');
const { runMigrations } = require('../db/migrate');

const SIMBOLOS = [
  { mercado: 'nyse', simbolo: 'AAPL', nombre: 'Apple Inc.', moneda: 'USD', orden: 1 },
  { mercado: 'nyse', simbolo: 'MSFT', nombre: 'Microsoft Corp.', moneda: 'USD', orden: 2 },
  { mercado: 'nyse', simbolo: 'NVDA', nombre: 'NVIDIA Corp.', moneda: 'USD', orden: 3 },
  { mercado: 'nyse', simbolo: 'AMZN', nombre: 'Amazon.com Inc.', moneda: 'USD', orden: 4 },
  { mercado: 'nyse', simbolo: 'GOOGL', nombre: 'Alphabet Inc.', moneda: 'USD', orden: 5 },
  { mercado: 'nyse', simbolo: 'META', nombre: 'Meta Platforms Inc.', moneda: 'USD', orden: 6 },
  { mercado: 'nyse', simbolo: 'TSLA', nombre: 'Tesla Inc.', moneda: 'USD', orden: 7 },
  { mercado: 'nyse', simbolo: 'NFLX', nombre: 'Netflix Inc.', moneda: 'USD', orden: 8 },
  { mercado: 'nyse', simbolo: 'JPM', nombre: 'JPMorgan Chase & Co.', moneda: 'USD', orden: 9 },
  { mercado: 'nyse', simbolo: 'V', nombre: 'Visa Inc.', moneda: 'USD', orden: 10 },
  { mercado: 'nyse', simbolo: 'KO', nombre: 'The Coca-Cola Company', moneda: 'USD', orden: 11 },
  { mercado: 'nyse', simbolo: 'DIS', nombre: 'The Walt Disney Company', moneda: 'USD', orden: 12 },
  { mercado: 'bvl', simbolo: 'CREDITC1', nombre: 'Banco de Crédito del Perú', moneda: 'PEN', orden: 1 },
  { mercado: 'bvl', simbolo: 'ALICORC1', nombre: 'Alicorp S.A.A.', moneda: 'PEN', orden: 2 },
  { mercado: 'bvl', simbolo: 'SCOTIAC1', nombre: 'Scotiabank Perú S.A.A.', moneda: 'PEN', orden: 3 },
  { mercado: 'bvl', simbolo: 'INRETC1', nombre: 'InRetail Perú Corp.', moneda: 'USD', orden: 4 },
  { mercado: 'bvl', simbolo: 'FERREYC1', nombre: 'Ferreycorp S.A.A.', moneda: 'PEN', orden: 5 },
  { mercado: 'bvl', simbolo: 'BUENAVC1', nombre: 'Compañía de Minas Buenaventura S.A.A.', moneda: 'PEN', orden: 6 },
  { mercado: 'bvl', simbolo: 'VOLCABC1', nombre: 'Volcan Compañía Minera S.A.A. Class B', moneda: 'PEN', orden: 7 },
  { mercado: 'bvl', simbolo: 'CPACASC1', nombre: 'Cementos Pacasmayo S.A.A.', moneda: 'PEN', orden: 8 },
  { mercado: 'bvl', simbolo: 'IFS', nombre: 'Intercorp Financial Services Inc.', moneda: 'USD', orden: 9 },
  { mercado: 'bvl', simbolo: 'BAP', nombre: 'Credicorp Ltd.', moneda: 'USD', orden: 10 },
];

async function seedMercado() {
  let inserted = 0;
  for (const item of SIMBOLOS) {
    const result = await query(
      `INSERT INTO mercado_simbolos (mercado, simbolo, nombre, moneda, orden)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (mercado, simbolo) DO NOTHING`,
      [item.mercado, item.simbolo, item.nombre, item.moneda, item.orden]
    );
    inserted += result.rowCount || 0;
  }
  return inserted;
}

async function main() {
  await runMigrations();
  const inserted = await seedMercado();
  console.log(`Mercado seed complete. Inserted: ${inserted}, total defined: ${SIMBOLOS.length}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Mercado seed failed:', err.message);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
