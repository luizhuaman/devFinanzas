const YAHOO_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';
const TV_BVL_SCAN = 'https://scanner.tradingview.com/peru/scan';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const cache = new Map();

const NOMBRES_CORTOS = {
  TSM: 'Taiwan Semiconductor',
};

function nombreCorto(simbolo, nombre) {
  return NOMBRES_CORTOS[simbolo] || nombre;
}

function ttlMs() {
  const seconds = Number.parseInt(process.env.MARKET_CACHE_TTL_SECONDS, 10);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
}

function finiteOrNull(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function lastValue(list) {
  if (!Array.isArray(list)) return null;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i] !== null && list[i] !== undefined) return list[i];
  }
  return null;
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    throw new Error(`Proveedor respondio ${res.status}`);
  }
  return res.json();
}

async function getYahooQuote(row) {
  const url = `${YAHOO_BASE}/${encodeURIComponent(row.simbolo)}?interval=1d&range=1d`;
  const json = await fetchJson(url);
  const result = json?.chart?.result?.[0];
  if (!result || !result.meta) return null;

  const meta = result.meta;
  const quote = result.indicators?.quote?.[0] || {};
  const ultimo = Number(meta.regularMarketPrice ?? lastValue(quote.close));
  if (!Number.isFinite(ultimo)) return null;

  const apertura = Number(lastValue(quote.open) ?? ultimo);
  const maximo = Number(meta.regularMarketDayHigh ?? lastValue(quote.high) ?? ultimo);
  const minimo = Number(meta.regularMarketDayLow ?? lastValue(quote.low) ?? ultimo);
  const volumen = Number(meta.regularMarketVolume ?? lastValue(quote.volume) ?? 0);

  const cambio =
    Number.isFinite(apertura) && apertura > 0 ? ultimo - apertura : 0;
  const cambioPct =
    Number.isFinite(apertura) && apertura > 0 ? (cambio / apertura) * 100 : 0;

  return {
    simbolo: row.simbolo,
    nombre: nombreCorto(row.simbolo, meta.longName || meta.shortName || row.nombre),
    moneda: meta.currency || row.moneda,
    ultimo,
    apertura,
    maximo,
    minimo,
    cambio,
    cambio_pct: cambioPct,
    volumen,
    minimo_52s: finiteOrNull(meta.fiftyTwoWeekLow),
    maximo_52s: finiteOrNull(meta.fiftyTwoWeekHigh),
    hora: meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString(),
  };
}

async function getYahooQuotes(rows) {
  const settled = await Promise.allSettled(rows.map((row) => getYahooQuote(row)));
  const simbolos = [];
  for (let i = 0; i < rows.length; i += 1) {
    const outcome = settled[i];
    if (outcome.status === 'fulfilled' && outcome.value) {
      simbolos.push(outcome.value);
    }
  }
  if (simbolos.length === 0 && rows.length > 0) {
    throw new Error('Yahoo Finance no devolvio cotizaciones');
  }
  return { fuente: 'Yahoo Finance', simbolos };
}

async function getBvlQuotes(rows) {
  const fetchedAt = new Date().toISOString();
  const tickers = rows.map((row) => `BVL:${row.simbolo}`);
  const json = await fetchJson(TV_BVL_SCAN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      symbols: { tickers, query: { types: [] } },
      columns: [
        'name',
        'close',
        'open',
        'high',
        'low',
        'volume',
        'currency',
        'description',
        'price_52_week_high',
        'price_52_week_low',
        'earnings_per_share_basic_ttm',
        'market_cap_basic',
      ],
    }),
  });

  const bySymbol = new Map();
  for (const item of json?.data || []) {
    const d = item.d || [];
    const symbol = String(item.s || '').split(':').pop();
    bySymbol.set(symbol, d);
  }

  const simbolos = [];
  for (const row of rows) {
    const d = bySymbol.get(row.simbolo);
    if (!d || !Number.isFinite(Number(d[1]))) continue;
    const ultimo = Number(d[1]);
    const apertura = Number(d[2] ?? d[1]);
    const cambio = Number.isFinite(apertura) && apertura > 0 ? ultimo - apertura : 0;
    const cambioPct =
      Number.isFinite(apertura) && apertura > 0 ? (cambio / apertura) * 100 : 0;
    simbolos.push({
      simbolo: row.simbolo,
      nombre: nombreCorto(row.simbolo, d[7] || row.nombre),
      moneda: d[6] || row.moneda,
      ultimo,
      apertura,
      maximo: Number(d[3] ?? d[1]),
      minimo: Number(d[4] ?? d[1]),
      cambio,
      cambio_pct: cambioPct,
      volumen: Number(d[5] ?? 0),
      minimo_52s: finiteOrNull(d[9]),
      maximo_52s: finiteOrNull(d[8]),
      eps_ttm: finiteOrNull(d[10]),
      market_cap: finiteOrNull(d[11]),
      hora: fetchedAt,
    });
  }

  if (simbolos.length === 0 && rows.length > 0) {
    throw new Error('TradingView no devolvio cotizaciones para BVL');
  }
  return { fuente: 'TradingView', simbolos };
}

async function getCotizaciones(mercado, rows) {
  const key = `${mercado}:${rows.map((row) => row.simbolo).join(',')}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return { ...cached.value, cache: true };
  }

  try {
    const result = mercado === 'bvl' ? await getBvlQuotes(rows) : await getYahooQuotes(rows);
    const value = {
      mercado,
      fuente: result.fuente,
      actualizado_en: new Date().toISOString(),
      stale: false,
      simbolos: result.simbolos,
    };
    cache.set(key, { value, expiresAt: now + ttlMs() });
    return { ...value, cache: false };
  } catch (err) {
    if (cached) {
      return { ...cached.value, stale: true, cache: true, error: err.message };
    }
    throw err;
  }
}

function getSesionMercado(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  const weekday = get('weekday');
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const minutes = hour * 60 + minute;
  const isWeekday = !['Sat', 'Sun'].includes(weekday);
  const abierto = isWeekday && minutes >= 9 * 60 && minutes < 16 * 60;
  return {
    abierto,
    horario: '09:00-16:00',
    zona: 'America/Lima',
  };
}

async function validarSimbolo(mercado, simbolo, nombreFallback) {
  const row = { mercado, simbolo, nombre: nombreFallback || simbolo, moneda: mercado === 'bvl' ? 'PEN' : 'USD' };
  try {
    const result = mercado === 'bvl' ? await getBvlQuotes([row]) : await getYahooQuotes([row]);
    const quote = result.simbolos[0];
    if (!quote) return null;
    return { nombre: quote.nombre || row.nombre, moneda: quote.moneda || row.moneda };
  } catch {
    return null;
  }
}

module.exports = { getCotizaciones, validarSimbolo, getSesionMercado };
