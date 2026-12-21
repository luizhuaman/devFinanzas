const Parser = require('rss-parser');
const { query, withTransaction } = require('../config/db');

const parser = new Parser({
  timeout: 15000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
});

const FEEDS_BASE = [
  {
    fuente: 'CNBC',
    url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html',
    categoria: 'Mercados',
  },
  {
    fuente: 'CNBC',
    url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html',
    categoria: 'Mercados',
  },
  {
    fuente: 'MarketWatch',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
    categoria: 'Mercados',
  },
  {
    fuente: 'WSJ Markets',
    url: 'https://feeds.a.dj.com/rss/RSSMarketsMain.xml',
    categoria: 'Mercados',
  },
  {
    fuente: 'Investing.com',
    url: 'https://www.investing.com/rss/news.rss',
    categoria: 'Mercados',
  },
  {
    fuente: 'Nasdaq',
    url: 'https://www.nasdaq.com/feed/rssoutbound?category=Markets',
    categoria: 'Mercados',
  },
  {
    fuente: 'The Motley Fool',
    url: 'https://www.fool.com/feeds/index.aspx',
    categoria: 'Empresas',
  },
];

const TRACKING_PARAMS = new Set([
  'guccounter',
  'yptr',
  '.tsrc',
  'soc_src',
  'soc_trk',
  'ncid',
  'taid',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
]);

function limpiarTexto(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarUrl(value) {
  try {
    const url = new URL(value);
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(key) || key.startsWith('utm_')) url.searchParams.delete(key);
    }
    url.hash = '';
    return url.toString();
  } catch {
    return String(value || '').trim();
  }
}

function fechaIso(...values) {
  for (const value of values) {
    if (!value) continue;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function clasificar(texto, porDefecto) {
  const t = String(texto || '').toLowerCase();
  if (
    /(\bai\b|artificial intelligence|openai|nvidia|semiconductor|chip|software|technology|\btech\b|apple|microsoft|meta|tesla|alphabet|google|robot|cyber)/.test(
      t
    )
  ) {
    return 'Tecnología';
  }
  if (
    /(election|president|trump|biden|congress|senate|white house|government|policy|regulation|tariff)/.test(
      t
    )
  ) {
    return 'Política';
  }
  if (
    /(economy|inflation|federal reserve|\bfed\b|gdp|jobs report|payroll|recession|interest rate|central bank)/.test(
      t
    )
  ) {
    return 'Economía';
  }
  if (
    /(stock|stocks|market|markets|wall street|s&p|nasdaq|dow|bond|yield|oil|gold|bitcoin|crypto|futures)/.test(
      t
    )
  ) {
    return 'Mercados';
  }
  return porDefecto || 'Empresas';
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function construirDetectorSimbolos(simbolos) {
  const entradas = [];
  for (const item of simbolos) {
    if (!item?.simbolo) continue;
    const simbolo = String(item.simbolo).toUpperCase();
    const nombre = limpiarTexto(item.nombre)
      .replace(/^The\s+/i, '')
      .replace(/[.,]/g, ' ')
      .trim();
    const palabra = nombre
      .replace(
        /\b(inc|corp|corporation|company|co|ltd|limited|plc|sa|saa|s a a|class [a-z]|holdings|group)\b/gi,
        ''
      )
      .trim()
      .split(/\s+/)[0];
    entradas.push({
      simbolo,
      nombre: nombre.toLowerCase(),
      palabra: palabra?.length >= 3 ? palabra.toLowerCase() : null,
    });
  }

  return function detectar(texto) {
    const original = String(texto || '');
    const lower = original.toLowerCase();
    for (const entry of entradas) {
      if (new RegExp(`\\b${escaparRegex(entry.simbolo)}\\b`).test(original)) return entry.simbolo;
      if (entry.nombre.length >= 4 && lower.includes(entry.nombre)) return entry.simbolo;
      if (entry.palabra && lower.includes(entry.palabra)) return entry.simbolo;
    }
    return null;
  };
}

function itemNormalizado(item, feedDef, detectarSimbolo) {
  const titulo = limpiarTexto(item.title);
  const url = normalizarUrl(item.link || item.guid);
  if (!titulo || !url) return null;

  const resumen = limpiarTexto(item.contentSnippet || item.content || item.summary).slice(0, 420);
  const texto = `${titulo} ${resumen}`;
  const simbolo = detectarSimbolo(texto);
  const categoria = clasificar(texto, feedDef.categoria);
  return {
    titulo: titulo.slice(0, 300),
    resumen: resumen || null,
    fuente: feedDef.fuente,
    url,
    fecha_publicacion: fechaIso(item.isoDate, item.pubDate),
    categoria,
    simbolo,
  };
}

async function obtenerContextoSimbolos() {
  const { rows } = await query(
    `SELECT simbolo, nombre FROM mercado_simbolos
     UNION
     SELECT simbolo, nombre FROM activos`
  );
  return rows.map((row) => ({
    simbolo: String(row.simbolo || '').toUpperCase(),
    nombre: row.nombre || '',
  }));
}

async function obtenerSimbolosYahoo(simbolos = null) {
  if (Array.isArray(simbolos) && simbolos.length > 0) {
    return simbolos.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
  }
  const { rows } = await query(
    `SELECT simbolo FROM mercado_simbolos
     WHERE mercado = 'nyse'
     ORDER BY orden ASC, simbolo ASC
     LIMIT 8`
  );
  return rows.map((row) => row.simbolo);
}

function construirFeeds(simbolosYahoo, limite) {
  const feeds = FEEDS_BASE.map((feed) => ({ ...feed, limite }));
  for (const simbolo of simbolosYahoo) {
    feeds.push({
      fuente: 'Yahoo Finance',
      url: `https://finance.yahoo.com/rss/headline?s=${encodeURIComponent(simbolo)}`,
      categoria: 'Empresas',
      simbolo,
      limite: Math.min(limite, 10),
    });
  }
  return feeds;
}

async function syncNoticias({
  limite = 12,
  simbolosYahoo = null,
  logger = console.log,
  concurrencia = 3,
} = {}) {
  const simbolos = await obtenerContextoSimbolos();
  const detectarSimbolo = construirDetectorSimbolos(simbolos);
  const yahoo = await obtenerSimbolosYahoo(simbolosYahoo);
  const feeds = construirFeeds(yahoo, limite);
  const resultados = new Array(feeds.length);
  const errores = [];
  let cursor = 0;

  async function worker() {
    while (cursor < feeds.length) {
      const index = cursor;
      cursor += 1;
      const feed = feeds[index];
      try {
        const parsed = await parser.parseURL(feed.url);
        const items = (parsed.items || [])
          .slice(0, feed.limite)
          .map((item) => itemNormalizado(item, feed, detectarSimbolo))
          .filter(Boolean);
        resultados[index] = { feed, items };
      } catch (err) {
        errores.push({ fuente: feed.fuente, url: feed.url, error: err.message });
        resultados[index] = { feed, items: [] };
      }
    }
  }

  const workers = Math.max(1, Math.min(Number(concurrencia) || 1, 5));
  await Promise.all(Array.from({ length: workers }, () => worker()));

  const dedupe = new Map();
  let duplicadosBatch = 0;
  for (const result of resultados) {
    for (const item of result?.items || []) {
      const previo = dedupe.get(item.url);
      if (previo) {
        duplicadosBatch += 1;
        if (!previo.simbolo && item.simbolo) previo.simbolo = item.simbolo;
        if (previo.resumen && !item.resumen) continue;
        continue;
      }
      dedupe.set(item.url, item);
    }
  }

  const { rows: existentesRows } = await query(
    'SELECT url FROM noticias WHERE url IS NOT NULL'
  );
  const existentes = new Set(existentesRows.map((row) => row.url));
  const nuevos = [];
  let existentesCount = 0;
  for (const item of dedupe.values()) {
    if (existentes.has(item.url)) {
      existentesCount += 1;
      continue;
    }
    nuevos.push(item);
  }

  let insertados = 0;
  if (nuevos.length > 0) {
    await withTransaction(async (client) => {
      for (const item of nuevos) {
        await client.query(
          `INSERT INTO noticias
             (titulo, resumen, fuente, url, fecha_publicacion, categoria, simbolo)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            item.titulo,
            item.resumen,
            item.fuente,
            item.url,
            item.fecha_publicacion,
            item.categoria,
            item.simbolo,
          ]
        );
        insertados += 1;
      }
    });
  }

  if (logger) {
    logger(
      `Noticias: ${insertados} nuevas, ${existentesCount} ya existian, ${duplicadosBatch} duplicadas en lote, ${errores.length} feeds con error`
    );
  }
  return {
    feeds: feeds.length,
    insertados,
    existentes: existentesCount,
    duplicados: duplicadosBatch,
    errores,
  };
}

module.exports = { syncNoticias };
