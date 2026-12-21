const { syncEventos, todayLimaIso } = require('./eventos.service');

const SYNC_TZ = process.env.EVENT_SYNC_TZ || 'America/Lima';
const HOURS = (process.env.EVENT_SYNC_HOURS || '10,13,17')
  .split(',')
  .map((value) => Number.parseInt(value.trim(), 10))
  .filter((value) => Number.isFinite(value) && value >= 0 && value <= 23);

let timer = null;
let lastSlot = null;
let running = false;

function limaParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SYNC_TZ,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function checkSchedule() {
  if (running) return;
  const parts = limaParts();
  const isWeekday = !['Sat', 'Sun'].includes(parts.weekday);
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  if (!isWeekday || minute !== 0 || !HOURS.includes(hour)) return;

  const slot = `${parts.year}-${parts.month}-${parts.day} ${hour}:00`;
  if (lastSlot === slot) return;
  lastSlot = slot;
  running = true;

  console.log(`[eventos-scheduler] Inicio sincronizacion ${slot} (${SYNC_TZ})`);
  syncEventos({ modo: 'auto', logger: console.log })
    .then((result) => {
      console.log(
        `[eventos-scheduler] Fin ${todayLimaIso()}: modo=${result.modo} ` +
          `ok=${result.resultados.filter((item) => item.estado === 'ok').length}`
      );
    })
    .catch((err) => {
      console.error('[eventos-scheduler] Error', err.message);
    })
    .finally(() => {
      running = false;
    });
}

function startEventosScheduler() {
  if (String(process.env.EVENT_SYNC_SCHEDULER || 'true').toLowerCase() === 'false') {
    console.log('[eventos-scheduler] Deshabilitado por EVENT_SYNC_SCHEDULER=false');
    return null;
  }
  if (process.env.VERCEL) {
    console.log('[eventos-scheduler] Omitido en Vercel; usar cron externo + POST /api/eventos/sync');
    return null;
  }
  if (timer) return timer;

  checkSchedule();
  timer = setInterval(checkSchedule, 30000);
  if (typeof timer.unref === 'function') timer.unref();
  console.log(
    `[eventos-scheduler] Activo lun-vie ${HOURS.join(', ')}h (${SYNC_TZ})`
  );
  return timer;
}

module.exports = { startEventosScheduler, checkSchedule, limaParts };
