require('dotenv').config();
const { pool, query, withTransaction } = require('../config/db');
const { resolverPlantilla } = require('../services/plantillas.service');

const FECHA = '2026-12-18';

const ASSETS = [
  {
    simbolo: 'CREDITC1',
    nombre: 'Banco de Crédito del Perú',
    tipo: 'accion',
    mercado: 'local',
    bolsa: 'BVL',
    moneda: 'PEN',
  },
  {
    simbolo: 'BUENAVC1',
    nombre: 'Compañía de Minas Buenaventura S.A.A.',
    tipo: 'accion',
    mercado: 'local',
    bolsa: 'BVL',
    moneda: 'PEN',
  },
  {
    simbolo: 'FERREYC1',
    nombre: 'Ferreycorp S.A.A.',
    tipo: 'accion',
    mercado: 'local',
    bolsa: 'BVL',
    moneda: 'PEN',
  },
  {
    simbolo: 'SCOTIAC1',
    nombre: 'Scotiabank Perú S.A.A.',
    tipo: 'accion',
    mercado: 'local',
    bolsa: 'BVL',
    moneda: 'PEN',
  },
  {
    simbolo: 'NVDA',
    nombre: 'NVIDIA Corp.',
    tipo: 'accion',
    mercado: 'extranjero',
    bolsa: 'NASDAQ',
    moneda: 'USD',
  },
];

const PRICES = [
  ['CREDITC1', '2026-11-28', 10.9, 'PEN'],
  ['CREDITC1', FECHA, 11.2, 'PEN'],
  ['BUENAVC1', '2026-11-28', 14.2, 'PEN'],
  ['BUENAVC1', FECHA, 14.8, 'PEN'],
  ['FERREYC1', '2026-11-28', 3.25, 'PEN'],
  ['FERREYC1', FECHA, 3.35, 'PEN'],
  ['SCOTIAC1', '2026-11-28', 16.1, 'PEN'],
  ['SCOTIAC1', FECHA, 16.5, 'PEN'],
  ['NVDA', '2026-11-28', 128.0, 'USD'],
  ['NVDA', FECHA, 135.0, 'USD'],
  ['MSFT', FECHA, 440.0, 'USD'],
  ['SPY', FECHA, 590.0, 'USD'],
];

const CARTERAS = [
  {
    nombre: 'BVL',
    descripcion: 'Acciones locales en PEN',
    moneda_base: 'PEN',
    broker: 'Trii',
    moneda: 'PEN',
    nota: 'Carga inicial BVL PEN',
    compras: [
      { simbolo: 'CREDITC1', cantidad: 120, precio: 11.2 },
      { simbolo: 'BUENAVC1', cantidad: 80, precio: 14.8 },
      { simbolo: 'FERREYC1', cantidad: 300, precio: 3.35 },
      { simbolo: 'SCOTIAC1', cantidad: 60, precio: 16.5 },
    ],
  },
  {
    nombre: 'NYSE',
    descripcion: 'Acciones extranjeras en USD',
    moneda_base: 'USD',
    broker: 'Happi',
    moneda: 'USD',
    nota: 'Carga inicial NYSE USD',
    compras: [
      { simbolo: 'MSFT', cantidad: 4, precio: 440.0 },
      { simbolo: 'SPY', cantidad: 3, precio: 590.0 },
      { simbolo: 'NVDA', cantidad: 10, precio: 135.0 },
    ],
  },
];

function round4(value) {
  return Math.round(Number(value) * 10000) / 10000;
}

async function getDemoUser() {
  const { rows } = await query('SELECT id FROM usuarios WHERE email = $1', [
    'demo@finanzas.local',
  ]);
  if (!rows[0]) throw new Error('No existe el usuario demo@finanzas.local');
  return rows[0].id;
}

async function ensureAsset(asset) {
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

async function ensurePrice(activoId, fecha, precio, moneda) {
  await query(
    `INSERT INTO precios (activo_id, fecha, precio_cierre, moneda)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (activo_id, fecha) DO UPDATE SET
       precio_cierre = EXCLUDED.precio_cierre,
       moneda = EXCLUDED.moneda`,
    [activoId, fecha, precio, moneda]
  );
}

async function getSaldo(client, portafolioId, moneda) {
  const { rows } = await client.query(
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

async function ensurePortfolio(client, userId, cartera) {
  const brokerRes = await client.query('SELECT id FROM brokers WHERE nombre = $1', [
    cartera.broker,
  ]);
  const brokerId = brokerRes.rows[0]?.id || null;
  const existing = await client.query(
    'SELECT id FROM portafolios WHERE usuario_id = $1 AND nombre = $2',
    [userId, cartera.nombre]
  );
  if (existing.rowCount > 0) {
    const id = existing.rows[0].id;
    await client.query(
      `UPDATE portafolios
       SET descripcion = COALESCE(descripcion, $2),
           moneda_base = $3,
           broker_id = COALESCE(broker_id, $4)
       WHERE id = $1`,
      [id, cartera.descripcion, cartera.moneda_base, brokerId]
    );
    return id;
  }

  const { rows } = await client.query(
    `INSERT INTO portafolios (usuario_id, nombre, descripcion, moneda_base, broker_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [userId, cartera.nombre, cartera.descripcion, cartera.moneda_base, brokerId]
  );
  return rows[0].id;
}

async function seedCartera(userId, cartera, assetIds) {
  return withTransaction(async (client) => {
    const portafolioId = await ensurePortfolio(client, userId, cartera);
    const already = await client.query(
      'SELECT 1 FROM transacciones WHERE portafolio_id = $1 AND notas = $2 LIMIT 1',
      [portafolioId, cartera.nota]
    );
    if (already.rowCount > 0) return { portafolioId, compras: 0, deposito: 0 };

    const pfRes = await client.query('SELECT broker_id FROM portafolios WHERE id = $1', [
      portafolioId,
    ]);
    const brokerId = pfRes.rows[0]?.broker_id;
    if (!brokerId) throw new Error(`El portafolio ${cartera.nombre} no tiene broker asignado`);

    const plantilla = await resolverPlantilla(brokerId, FECHA, cartera.moneda, client);
    const pct = Number(plantilla.comision_compra_pct || 0);
    const costoOperacion = round4(Number(plantilla.costo_operacion || 0));
    const impuestoPct = Number(plantilla.impuesto_pct || 0);
    const compras = cartera.compras.map((item) => {
      const importe = item.cantidad * item.precio;
      const comision = round4(importe * (pct / 100));
      const impuesto = round4(importe * (impuestoPct / 100));
      return {
        ...item,
        comision,
        costoOperacion,
        impuesto,
        total: importe + comision + costoOperacion + impuesto,
      };
    });
    const totalCompras = compras.reduce((sum, item) => sum + item.total, 0);
    const saldo = await getSaldo(client, portafolioId, cartera.moneda);

    let deposito = 0;
    if (saldo < totalCompras) {
      const costoDeposito = Number(plantilla.costo_deposito || 0);
      const monto = round4(totalCompras - saldo + costoDeposito + 10);
      await client.query(
        `INSERT INTO movimientos_efectivo
           (portafolio_id, tipo, moneda, monto, fecha, notas, costo, plantilla_id)
         VALUES ($1, 'deposito', $2, $3, $4, $5, $6, $7)`,
        [
          portafolioId,
          cartera.moneda,
          monto,
          FECHA,
          `Fondeo ${cartera.nota}`,
          costoDeposito,
          plantilla.id,
        ]
      );
      deposito = monto;
    }

    for (const compra of compras) {
      const activoId = assetIds[compra.simbolo];
      const activoRes = await client.query('SELECT moneda FROM activos WHERE id = $1', [activoId]);
      const moneda = activoRes.rows[0]?.moneda || cartera.moneda;
      await client.query(
        `INSERT INTO transacciones
           (portafolio_id, activo_id, tipo, fecha, cantidad, precio_unitario, comision,
            costo_operacion, impuesto, moneda, tipo_cambio, notas, plantilla_id)
         VALUES ($1, $2, 'compra', $3, $4, $5, $6, $7, $8, $9, 1, $10, $11)`,
        [
          portafolioId,
          activoId,
          FECHA,
          compra.cantidad,
          compra.precio,
          compra.comision,
          compra.costoOperacion,
          compra.impuesto,
          moneda,
          cartera.nota,
          plantilla.id,
        ]
      );
    }

    return { portafolioId, compras: compras.length, deposito };
  });
}

async function main() {
  const userId = await getDemoUser();
  const assetIds = {};
  for (const asset of ASSETS) {
    assetIds[asset.simbolo] = await ensureAsset(asset);
  }
  for (const simbolo of [...new Set(PRICES.map(([item]) => item))]) {
    if (assetIds[simbolo]) continue;
    const { rows } = await query('SELECT id FROM activos WHERE simbolo = $1', [simbolo]);
    if (!rows[0]) throw new Error(`No existe el activo ${simbolo}`);
    assetIds[simbolo] = rows[0].id;
  }
  for (const [simbolo, fecha, precio, moneda] of PRICES) {
    await ensurePrice(assetIds[simbolo], fecha, precio, moneda);
  }

  for (const cartera of CARTERAS) {
    const result = await seedCartera(userId, cartera, assetIds);
    console.log(
      `${cartera.nombre}: compras=${result.compras} deposito=${result.deposito.toFixed(2)} ${cartera.moneda}`
    );
  }
}

main()
  .catch((err) => {
    console.error('Seed carteras failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
