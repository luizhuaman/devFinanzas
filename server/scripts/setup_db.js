require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool, query } = require('../config/db');
const { runMigrations } = require('../db/migrate');

const ASSETS = [
  { simbolo: 'AAPL', nombre: 'Apple Inc.', tipo: 'accion', mercado: 'extranjero', bolsa: 'NASDAQ', moneda: 'USD' },
  { simbolo: 'MSFT', nombre: 'Microsoft Corp.', tipo: 'accion', mercado: 'extranjero', bolsa: 'NASDAQ', moneda: 'USD' },
  { simbolo: 'SPY', nombre: 'SPDR S&P 500 ETF', tipo: 'etf', mercado: 'extranjero', bolsa: 'NYSE', moneda: 'USD' },
  { simbolo: 'ALICORC1', nombre: 'Alicorp S.A.A.', tipo: 'accion', mercado: 'local', bolsa: 'BVL', moneda: 'USD' },
];

const TRANSACTIONS = [
  { simbolo: 'AAPL', tipo: 'compra', fecha: '2024-01-15', cantidad: 10, precio: 180.0, comision: 1.0 },
  { simbolo: 'MSFT', tipo: 'compra', fecha: '2024-02-01', cantidad: 5, precio: 400.0, comision: 1.0 },
  { simbolo: 'SPY', tipo: 'compra', fecha: '2024-03-01', cantidad: 8, precio: 500.0, comision: 1.0 },
  { simbolo: 'ALICORC1', tipo: 'compra', fecha: '2024-02-10', cantidad: 100, precio: 6.5, comision: 2.0 },
];

const PRICES = [
  ['AAPL', '2024-01-15', 180.0],
  ['AAPL', '2024-06-28', 210.0],
  ['AAPL', '2024-12-31', 250.0],
  ['MSFT', '2024-02-01', 400.0],
  ['MSFT', '2024-06-28', 420.0],
  ['MSFT', '2024-12-31', 440.0],
  ['SPY', '2024-03-01', 500.0],
  ['SPY', '2024-06-28', 520.0],
  ['SPY', '2024-12-31', 590.0],
  ['ALICORC1', '2024-02-10', 6.5],
  ['ALICORC1', '2024-06-28', 6.8],
  ['ALICORC1', '2024-12-31', 7.2],
];

async function upsertDemoUser() {
  const email = 'demo@finanzas.local';
  const existing = await query('SELECT id FROM usuarios WHERE email = $1', [email]);
  if (existing.rowCount > 0) return existing.rows[0].id;

  const passwordHash = await bcrypt.hash('demo1234', 10);
  const { rows } = await query(
    `INSERT INTO usuarios (nombre, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ['Inversor', email, passwordHash]
  );
  return rows[0].id;
}

async function upsertAsset(asset) {
  const { rows } = await query(
    `INSERT INTO activos (simbolo, nombre, tipo, mercado, bolsa, moneda)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (simbolo) DO UPDATE SET
       nombre = EXCLUDED.nombre,
       tipo = EXCLUDED.tipo,
       mercado = EXCLUDED.mercado,
       bolsa = EXCLUDED.bolsa,
       moneda = EXCLUDED.moneda
     RETURNING id`,
    [asset.simbolo, asset.nombre, asset.tipo, asset.mercado, asset.bolsa, asset.moneda]
  );
  return rows[0].id;
}

async function ensurePortfolio(userId) {
  const nombre = 'Mi portafolio global';
  const existing = await query(
    'SELECT id FROM portafolios WHERE usuario_id = $1 AND nombre = $2',
    [userId, nombre]
  );
  if (existing.rowCount > 0) return existing.rows[0].id;

  const { rows } = await query(
    `INSERT INTO portafolios (usuario_id, nombre, descripcion, moneda_base)
     VALUES ($1, $2, $3, 'USD')
     RETURNING id`,
    [userId, nombre, 'Portafolio de demostracion con acciones locales y extranjeras']
  );
  return rows[0].id;
}

async function seed() {
  const userId = await upsertDemoUser();

  const assetIds = {};
  for (const asset of ASSETS) {
    assetIds[asset.simbolo] = await upsertAsset(asset);
  }

  const portfolioId = await ensurePortfolio(userId);

  const txCount = await query(
    'SELECT COUNT(*)::int AS n FROM transacciones WHERE portafolio_id = $1',
    [portfolioId]
  );

  if (txCount.rows[0].n === 0) {
    for (const tx of TRANSACTIONS) {
      await query(
        `INSERT INTO transacciones
           (portafolio_id, activo_id, tipo, fecha, cantidad, precio_unitario, comision, moneda, tipo_cambio)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'USD', 1)`,
        [portfolioId, assetIds[tx.simbolo], tx.tipo, tx.fecha, tx.cantidad, tx.precio, tx.comision]
      );
    }
  }

  for (const [simbolo, fecha, precio] of PRICES) {
    await query(
      `INSERT INTO precios (activo_id, fecha, precio_cierre, moneda)
       VALUES ($1, $2, $3, 'USD')
       ON CONFLICT (activo_id, fecha) DO UPDATE SET precio_cierre = EXCLUDED.precio_cierre`,
      [assetIds[simbolo], fecha, precio]
    );
  }

  return { email: 'demo@finanzas.local' };
}

async function main() {
  await runMigrations();
  const demo = await seed();
  console.log('Seed complete.');
  console.log(`Demo user: ${demo.email} / demo1234`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Setup failed:', err.message);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
