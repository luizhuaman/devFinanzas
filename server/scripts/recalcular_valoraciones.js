require('dotenv').config();
const { pool } = require('../config/db');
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

  await sembrarBenchmarks({ logger: console.log });
  const result = await recalcularValoraciones({ mercado, simbolos, logger: console.log });
  console.log(JSON.stringify(result, null, 2));
  if (result.errores.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error('Recalcular valoraciones failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
