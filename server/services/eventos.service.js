const { query, withTransaction } = require('../config/db');
const {
  fetchAlphaVantageEvents,
  fetchYahooEvents,
  fetchSecEvents,
  fetchSmvEvents,
  fetchBvlEvents,
  dedupeEvents,
} = require('./eventosScrapers');

const INITIAL_DESDE = process.env.EVENT_SYNC_INICIAL_DESDE || '2026-09-01';
const INITIAL_HASTA = process.env.EVENT_SYNC_INICIAL_HASTA || '2027-03-30';
const SYNC_TZ = process.env.EVENT_SYNC_TZ || 'America/Lima';

const SOURCES = [
  { nombre: 'alpha_vantage', fn: fetchAlphaVantageEvents, cursor: false },
  { nombre: 'yahoo', fn: fetchYahooEvents, cursor: false },
  { nombre: 'sec', fn: fetchSecEvents, cursor: true },
  { nombre: 'smv', fn: fetchSmvEvents, cursor: true },
  { nombre: 'bvl', fn: fetchBvlEvents, cursor: false },
];

function todayLimaIso() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SYNC_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDaysIso(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function maxDate(a, b) {
  return a >= b ? a : b;
}

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

async function hasPreviousSync() {
  const { rows } = await query(
    'SELECT 1 FROM eventos_sync_estado WHERE ultimo_exito IS NOT NULL LIMIT 1'
  );
  return rows.length > 0;
}

async function getEstado(fuente) {
  const { rows } = await query(
    `SELECT fuente, ultima_ejecucion, ultimo_exito, cursor_fecha::text AS cursor_fecha,
            ultima_ventana_desde, ultima_ventana_hasta, estado, error, resumen
     FROM eventos_sync_estado
     WHERE fuente = $1`,
    [fuente]
  );
  return rows[0] || null;
}

async function loadWatchlist(simbolos) {
  const { rows } = await query(
    `SELECT mercado, simbolo, nombre
     FROM mercado_simbolos
     WHERE mercado IN ('nyse', 'bvl')
     ORDER BY mercado, orden, simbolo`
  );
  if (!simbolos || simbolos.size === 0) return { watchlist: rows, descartados: 0 };
  const filtered = rows.filter((row) => simbolos.has(row.simbolo.toUpperCase()));
  const found = new Set(filtered.map((row) => row.simbolo.toUpperCase()));
  const descartados = [...simbolos].filter((symbol) => !found.has(symbol)).length;
  return { watchlist: filtered, descartados };
}

async function upsertEventos(events, client = null) {
  const runner = client || { query };
  const counts = { insertados: 0, actualizados: 0, sin_cambios: 0, descartados: 0 };

  for (const event of events) {
    if (
      !event ||
      !event.titulo ||
      !event.fecha ||
      !event.fuente ||
      !event.fuente_id ||
      !event.tipo ||
      !isValidDate(event.fecha)
    ) {
      counts.descartados += 1;
      continue;
    }

    const { rows } = await runner.query(
      `INSERT INTO eventos
         (titulo, descripcion, tipo, fecha, simbolo, mercado, estimado,
          fuente, fuente_id, fuente_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (fuente, fuente_id) DO UPDATE SET
         titulo = EXCLUDED.titulo,
         descripcion = EXCLUDED.descripcion,
         tipo = EXCLUDED.tipo,
         fecha = EXCLUDED.fecha,
         simbolo = EXCLUDED.simbolo,
         mercado = EXCLUDED.mercado,
         estimado = EXCLUDED.estimado,
         fuente_url = EXCLUDED.fuente_url,
         updated_at = now()
       WHERE eventos.titulo IS DISTINCT FROM EXCLUDED.titulo
          OR eventos.descripcion IS DISTINCT FROM EXCLUDED.descripcion
          OR eventos.tipo IS DISTINCT FROM EXCLUDED.tipo
          OR eventos.fecha IS DISTINCT FROM EXCLUDED.fecha
          OR eventos.simbolo IS DISTINCT FROM EXCLUDED.simbolo
          OR eventos.mercado IS DISTINCT FROM EXCLUDED.mercado
          OR eventos.estimado IS DISTINCT FROM EXCLUDED.estimado
          OR eventos.fuente_url IS DISTINCT FROM EXCLUDED.fuente_url
       RETURNING (xmax = 0) AS inserted`,
      [
        event.titulo,
        event.descripcion || null,
        event.tipo,
        event.fecha,
        event.simbolo || null,
        event.mercado || null,
        Boolean(event.estimado),
        event.fuente,
        event.fuente_id,
        event.fuente_url || null,
      ]
    );

    if (rows.length === 0) counts.sin_cambios += 1;
    else if (rows[0].inserted) counts.insertados += 1;
    else counts.actualizados += 1;
  }

  return counts;
}

async function registrarLog({ fuente, modo, desde, hasta, counts, estado, error, iniciadoEn }) {
  await query(
    `INSERT INTO eventos_sync_log
       (fuente, modo, desde, hasta, insertados, actualizados, sin_cambios, descartados,
        estado, error, iniciado_en, finalizado_en)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())`,
    [
      fuente,
      modo,
      desde,
      hasta,
      counts?.insertados || 0,
      counts?.actualizados || 0,
      counts?.sin_cambios || 0,
      counts?.descartados || 0,
      estado,
      error || null,
      iniciadoEn,
    ]
  );
}

async function guardarEstadoExito({ fuente, modo, desde, hasta, cursor, resumen }) {
  await query(
    `INSERT INTO eventos_sync_estado
       (fuente, ultima_ejecucion, ultimo_exito, cursor_fecha,
        ultima_ventana_desde, ultima_ventana_hasta, estado, error, resumen)
     VALUES ($1, now(), now(), $2, $3, $4, 'ok', NULL, $5)
     ON CONFLICT (fuente) DO UPDATE SET
       ultima_ejecucion = now(),
       ultimo_exito = now(),
       cursor_fecha = EXCLUDED.cursor_fecha,
       ultima_ventana_desde = EXCLUDED.ultima_ventana_desde,
       ultima_ventana_hasta = EXCLUDED.ultima_ventana_hasta,
       estado = 'ok',
       error = NULL,
       resumen = EXCLUDED.resumen`,
    [fuente, cursor, desde, hasta, JSON.stringify(resumen || {})]
  );
}

async function guardarEstadoError(fuente, error, resumen) {
  await query(
    `INSERT INTO eventos_sync_estado
       (fuente, ultima_ejecucion, estado, error, resumen)
     VALUES ($1, now(), 'error', $2, $3)
     ON CONFLICT (fuente) DO UPDATE SET
       ultima_ejecucion = now(),
       estado = 'error',
       error = EXCLUDED.error,
       resumen = EXCLUDED.resumen`,
    [fuente, error, JSON.stringify(resumen || {})]
  );
}

async function syncEventos({
  modo = 'auto',
  desde = null,
  hasta = null,
  simbolos = null,
  fuentes = null,
  dryRun = false,
  logger = console.log,
} = {}) {
  const globalDesde = desde || INITIAL_DESDE;
  const globalHasta = hasta || INITIAL_HASTA;
  if (!isValidDate(globalDesde) || !isValidDate(globalHasta) || globalDesde > globalHasta) {
    throw new Error('Rango de fechas invalido');
  }

  let modoEfectivo = modo;
  if (modoEfectivo === 'auto') {
    modoEfectivo = (await hasPreviousSync()) ? 'incremental' : 'full';
  }
  if (!['full', 'incremental'].includes(modoEfectivo)) {
    throw new Error('Modo de sincronizacion invalido');
  }

  const { watchlist, descartados } = await loadWatchlist(simbolos);
  if (watchlist.length === 0) {
    throw new Error('No hay simbolos de la watchlist para sincronizar');
  }

  const selected = fuentes ? new Set(fuentes) : null;
  const fuentesActivas = SOURCES.filter((source) => !selected || selected.has(source.nombre));
  const cursorDate = todayLimaIso();
  const resultados = [];
  const allEvents = [];

  for (const source of fuentesActivas) {
    const iniciadoEn = new Date();
    let sourceDesde = globalDesde;
    let sourceHasta = globalHasta;
    if (modoEfectivo === 'incremental' && source.cursor) {
      const estado = await getEstado(source.nombre);
      if (estado?.cursor_fecha) {
        const cursorIso = String(estado.cursor_fecha).slice(0, 10);
        sourceDesde = maxDate(globalDesde, addDaysIso(cursorIso, -1));
      }
    }

    try {
      logger(`[eventos] ${source.nombre}: ${modoEfectivo} ${sourceDesde} -> ${sourceHasta}`);
      const events = await source.fn({
        watchlist,
        desde: sourceDesde,
        hasta: sourceHasta,
        simbolos,
        logger,
      });
      const deduped = dedupeEvents(events);
      allEvents.push(...deduped);

      let counts = { insertados: 0, actualizados: 0, sin_cambios: 0, descartados: 0 };
      if (!dryRun) {
        counts = await withTransaction(async (client) => upsertEventos(deduped, client));
        await guardarEstadoExito({
          fuente: source.nombre,
          modo: modoEfectivo,
          desde: sourceDesde,
          hasta: sourceHasta,
          cursor: cursorDate,
          resumen: counts,
        });
        await registrarLog({
          fuente: source.nombre,
          modo: modoEfectivo,
          desde: sourceDesde,
          hasta: sourceHasta,
          counts,
          estado: 'ok',
          iniciadoEn,
        });
      }

      resultados.push({
        fuente: source.nombre,
        estado: 'ok',
        desde: sourceDesde,
        hasta: sourceHasta,
        ...counts,
        eventos: deduped.length,
      });
      logger(
        `[eventos] ${source.nombre}: ${deduped.length} eventos, insertados=${counts.insertados}, actualizados=${counts.actualizados}, sin_cambios=${counts.sin_cambios}`
      );
    } catch (err) {
      const error = err.message || String(err);
      logger(`[eventos] ${source.nombre}: error ${error}`);
      if (!dryRun) {
        await guardarEstadoError(source.nombre, error, {});
        await registrarLog({
          fuente: source.nombre,
          modo: modoEfectivo,
          desde: sourceDesde,
          hasta: sourceHasta,
          counts: null,
          estado: 'error',
          error,
          iniciadoEn,
        });
      }
      resultados.push({
        fuente: source.nombre,
        estado: 'error',
        desde: sourceDesde,
        hasta: sourceHasta,
        error,
        insertados: 0,
        actualizados: 0,
        sin_cambios: 0,
        descartados: 0,
        eventos: 0,
      });
    }
  }

  return {
    modo: modoEfectivo,
    desde: globalDesde,
    hasta: globalHasta,
    simbolos_descartados: descartados,
    resultados,
    eventos: dryRun ? dedupeEvents(allEvents) : undefined,
  };
}

module.exports = {
  syncEventos,
  upsertEventos,
  loadWatchlist,
  todayLimaIso,
  INITIAL_DESDE,
  INITIAL_HASTA,
};
