require('dotenv').config();
const { pool } = require('../config/db');
const { syncFundamentos } = require('../services/fundamentos.service');
const { recalcularValoraciones, sembrarBenchmarks } = require('../services/valoracion.service');

function getArg(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((arg) => arg.startsWith(prefix));
  return value ? value.slice(prefix.length) : null;
}

async function main() {
  const mercado = (getArg('mercado') || 'nyse').toLowerCase();
  const rawSimbolos = getArg('simbolos');
  const simbolos = rawSimbolos
    ? rawSimbolos
        .split(',')
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean)
    : null;
  const fechaCorte = getArg('fecha-corte');
  const soloFundamentales = process.argv.includes('--solo-fundamentales');

  await sembrarBenchmarks({ logger: console.log });
  const fundamentales = await syncFundamentos({
    mercado,
    simbolos,
    fechaCorte,
    logger: console.log,
  });

  let valoraciones = null;
  if (!soloFundamentales) {
    valoraciones = await recalcularValoraciones({ mercado, simbolos, logger: console.log });
  }

  console.log(
    JSON.stringify(
      {
        mercado,
        fundamentales: {
          total: fundamentales.total,
          insertados: fundamentales.insertados,
          sinCambios: fundamentales.sinCambios,
          errores: fundamentales.errores,
        },
        valoraciones,
      },
      null,
      2
    )
  );

  if (fundamentales.errores.length > 0 || (valoraciones?.errores || []).length > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Sync valoraciones failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
