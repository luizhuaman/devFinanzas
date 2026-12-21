require('dotenv').config();
const { pool } = require('../config/db');
const { syncEventos } = require('../services/eventos.service');

function getArg(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((arg) => arg.startsWith(prefix));
  return value ? value.slice(prefix.length) : null;
}

async function main() {
  const modo = getArg('modo') || 'auto';
  const desde = getArg('desde');
  const hasta = getArg('hasta');
  const rawSimbolos = getArg('simbolos');
  const rawFuentes = getArg('fuentes');
  const simbolos = rawSimbolos
    ? new Set(
        rawSimbolos
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean)
      )
    : null;
  const fuentes = rawFuentes
    ? rawFuentes
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : null;
  const dryRun = process.argv.includes('--dry-run');

  const result = await syncEventos({ modo, desde, hasta, simbolos, fuentes, dryRun });
  console.log(
    JSON.stringify(
      {
        modo: result.modo,
        desde: result.desde,
        hasta: result.hasta,
        simbolos_descartados: result.simbolos_descartados,
        resultados: result.resultados,
      },
      null,
      2
    )
  );

  if (dryRun && result.eventos?.length) {
    console.log('\nEventos normalizados:');
    const events = [...result.eventos].sort((a, b) =>
      a.fecha === b.fecha ? String(a.simbolo).localeCompare(String(b.simbolo)) : a.fecha.localeCompare(b.fecha)
    );
    for (const event of events) {
      console.log(
        `${event.fecha} [${event.tipo}] ${event.simbolo || '-'} (${event.fuente}${
          event.estimado ? ', estimado' : ''
        }): ${event.titulo}`
      );
    }
  }

  if (result.resultados.some((item) => item.estado === 'error')) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Sync eventos failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
