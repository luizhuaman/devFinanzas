require('dotenv').config();
const { pool } = require('../config/db');
const { sembrarBenchmarks } = require('../services/valoracion.service');

async function main() {
  const result = await sembrarBenchmarks({ logger: console.log });
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error('Seed benchmarks failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
