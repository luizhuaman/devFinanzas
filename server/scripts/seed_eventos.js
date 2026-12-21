require('dotenv').config();
const { pool, query, withTransaction } = require('../config/db');
const { runMigrations } = require('../db/migrate');
const { upsertEventos, INITIAL_DESDE, INITIAL_HASTA } = require('../services/eventos.service');

const EVENTOS = [
  {
    titulo: 'Presentación de resultados - Apple Inc.',
    descripcion: 'Evento de ejemplo para el calendario mensual',
    tipo: 'resultados',
    fecha: '2026-10-29',
    simbolo: 'AAPL',
    mercado: 'nyse',
    estimado: true,
    fuente: 'seed',
    fuente_id: 'seed:aapl:resultados',
  },
  {
    titulo: 'Entrega de dividendos - Alphabet Inc.',
    descripcion: 'Evento de ejemplo para el calendario mensual',
    tipo: 'dividendos',
    fecha: '2026-12-14',
    simbolo: 'GOOGL',
    mercado: 'nyse',
    estimado: false,
    fuente: 'seed',
    fuente_id: 'seed:googl:dividendos',
  },
  {
    titulo: 'Junta de accionistas - Minsur S.A.',
    descripcion: 'Evento de ejemplo para el calendario mensual',
    tipo: 'juntas',
    fecha: '2027-01-22',
    simbolo: 'MINSURI1',
    mercado: 'bvl',
    estimado: false,
    fuente: 'seed',
    fuente_id: 'seed:minsuri1:juntas',
  },
  {
    titulo: 'Presentación de estados financieros - Banco de Crédito del Perú',
    descripcion: 'Evento de ejemplo para el calendario mensual',
    tipo: 'resultados',
    fecha: '2027-02-12',
    simbolo: 'CREDITC1',
    mercado: 'bvl',
    estimado: true,
    fuente: 'seed',
    fuente_id: 'seed:creditc1:resultados',
  },
  {
    titulo: 'Actualización de información financiera - Microsoft Corp.',
    descripcion: 'Evento de ejemplo para el calendario mensual',
    tipo: 'otros',
    fecha: '2027-03-05',
    simbolo: 'MSFT',
    mercado: 'nyse',
    estimado: false,
    fuente: 'seed',
    fuente_id: 'seed:msft:otros',
  },
];

async function main() {
  await runMigrations();
  const force = process.argv.includes('--force');
  if (!force) {
    const { rows } = await query(
      'SELECT COUNT(*)::int AS total FROM eventos WHERE fecha BETWEEN $1 AND $2',
      [INITIAL_DESDE, INITIAL_HASTA]
    );
    if (rows[0].total > 0) {
      console.log(
        `Eventos seed omitidos: ya existen ${rows[0].total} eventos en el rango ${INITIAL_DESDE} -> ${INITIAL_HASTA}`
      );
      return;
    }
  }

  const counts = await withTransaction(async (client) => upsertEventos(EVENTOS, client));
  console.log(`Eventos seed insertados: ${counts.insertados}, actualizados: ${counts.actualizados}`);
}

main()
  .catch((err) => {
    console.error('Eventos seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
