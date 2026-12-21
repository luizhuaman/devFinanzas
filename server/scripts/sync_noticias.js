require('dotenv').config();
const { pool } = require('../config/db');
const { syncNoticias } = require('../services/noticias.service');

function getArg(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((arg) => arg.startsWith(prefix));
  return value ? value.slice(prefix.length) : null;
}

async function main() {
  const rawLimite = Number.parseInt(getArg('limite'), 10);
  const limite = Number.isFinite(rawLimite) && rawLimite > 0 ? Math.min(rawLimite, 30) : 12;
  const rawSimbolos = getArg('simbolos');
  const simbolosYahoo = rawSimbolos
    ? rawSimbolos
        .split(',')
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean)
    : null;

  const result = await syncNoticias({ limite, simbolosYahoo, logger: console.log });
  console.log(JSON.stringify(result, null, 2));
  if (result.insertados === 0 && result.errores.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error('Sync noticias failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
    process.exit(process.exitCode || 0);
  });
