const https = require('https');

const ALPHA_URL = 'https://www.alphavantage.co/query';
const YAHOO_QUOTE_BASE = 'https://finance.yahoo.com/quote';
const SEC_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const SEC_SUBMISSIONS_URL = 'https://data.sec.gov/submissions/CIK';
const BVL_API_BASE = 'https://dataondemand.bvl.com.pe/v1';
const SMV_BASE = 'https://www.smv.gob.pe/SIMV/';
const SCRAPER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SEC_UA = process.env.SEC_USER_AGENT || 'dev-finanzas/1.0 (contacto@finanzas.local)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function allowedSymbol(row, simbolos) {
  if (!simbolos || simbolos.size === 0) return true;
  return simbolos.has(String(row.simbolo || '').toUpperCase());
}

function inRange(fecha, desde, hasta) {
  return Boolean(fecha) && fecha >= desde && fecha <= hasta;
}

function decodeHtml(value) {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    aacute: 'á',
    eacute: 'é',
    iacute: 'í',
    oacute: 'ó',
    uacute: 'ú',
    ntilde: 'ñ',
    Aacute: 'Á',
    Eacute: 'É',
    Iacute: 'Í',
    Oacute: 'Ó',
    Uacute: 'Ú',
    Ntilde: 'Ñ',
    ordm: 'º',
    deg: '°',
  };
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const num = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    return named[code] || named[code.toLowerCase()] || match;
  });
}

function stripTags(html) {
  return decodeHtml(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseDmyToIso(value) {
  const match = String(value || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function formatIsoToDmy(value) {
  const [year, month, day] = String(value).split('-');
  return `${day}/${month}/${year}`;
}

async function fetchText(url, options = {}, timeoutMs = 20000) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': SCRAPER_UA,
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al consultar ${url}`);
  return res.text();
}

function fetchTextLargeHeaders(url, headers = {}, redirects = 4) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers, maxHeaderSize: 1024 * 1024 },
      (res) => {
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location &&
          redirects > 0
        ) {
          res.resume();
          resolve(fetchTextLargeHeaders(new URL(res.headers.location, url).href, headers, redirects - 1));
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} al consultar ${url}`));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => resolve(data));
      }
    );
    req.on('error', reject);
    req.setTimeout(20000, () => req.destroy(new Error('Tiempo de espera agotado')));
  });
}

async function fetchJson(url, options = {}, timeoutMs = 20000) {
  const text = await fetchText(
    url,
    { ...options, headers: { Accept: 'application/json', ...(options.headers || {}) } },
    timeoutMs
  );
  return JSON.parse(text);
}

function parseCsvLine(line) {
  const cells = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

async function fetchAlphaVantageEvents({ watchlist, desde, hasta, simbolos, logger }) {
  const rows = watchlist.filter(
    (row) => row.mercado === 'nyse' && allowedSymbol(row, simbolos)
  );
  if (rows.length === 0) return [];

  const key = process.env.ALPHA_VANTAGE_API_KEY || 'demo';
  const url = `${ALPHA_URL}?function=EARNINGS_CALENDAR&horizon=3month&apikey=${encodeURIComponent(key)}`;
  const csv = await fetchText(url, { headers: { Accept: '*/*' } }, 25000);
  const trimmed = csv.trim();
  if (trimmed.startsWith('{')) {
    let message = 'Alpha Vantage no devolvio el calendario';
    try {
      const parsed = JSON.parse(trimmed);
      message = parsed.Information || parsed.Note || parsed['Error Message'] || message;
    } catch {
      // ignore parse error
    }
    throw new Error(message);
  }

  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]);
  const index = Object.fromEntries(header.map((name, i) => [name.trim(), i]));
  const bySymbol = new Map(rows.map((row) => [row.simbolo.toUpperCase(), row]));
  const events = [];

  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const symbol = String(cells[index.symbol] || '').toUpperCase();
    const row = bySymbol.get(symbol);
    if (!row) continue;
    const fecha = String(cells[index.reportDate] || '').trim();
    if (!inRange(fecha, desde, hasta)) continue;
    const fiscal = String(cells[index.fiscalDateEnding] || '').trim();
    const estimate = String(cells[index.estimate] || '').trim();
    events.push({
      titulo: `Presentación de resultados - ${row.nombre || symbol}`,
      descripcion: `Resultado trimestral (cierre fiscal ${fiscal || 'N/D'})${
        estimate ? ` · EPS estimado: ${estimate}` : ''
      }`,
      tipo: 'resultados',
      fecha,
      simbolo: row.simbolo,
      mercado: 'nyse',
      estimado: true,
      fuente: 'alpha_vantage',
      fuente_id: `av:earnings:${symbol}:${fecha}`,
      fuente_url: 'https://www.alphavantage.co/documentation/#earnings-calendar',
    });
  }

  if (logger) logger(`Alpha Vantage: ${events.length} eventos en rango`);
  return events;
}

function extractYahooDate(text, key) {
  const re = new RegExp(`"${key}":(?:\\[)?\\{[^}]*?"fmt":"(\\d{4}-\\d{2}-\\d{2})"`);
  const match = text.match(re);
  return match ? match[1] : null;
}

async function fetchYahooEvents({ watchlist, desde, hasta, simbolos, logger }) {
  const rows = watchlist.filter(
    (row) => row.mercado === 'nyse' && allowedSymbol(row, simbolos)
  );
  if (rows.length === 0) return [];

  const events = [];
  let failures = 0;

  for (const row of rows) {
    const url = `${YAHOO_QUOTE_BASE}/${encodeURIComponent(row.simbolo)}/calendar/`;
    try {
      await sleep(150);
      const html = await fetchTextLargeHeaders(url, {
        'User-Agent': SCRAPER_UA,
        Accept: 'text/html',
      });
      const text = html.replace(/\\"/g, '"');
      const company = row.nombre || row.simbolo;
      const earningsDate = extractYahooDate(text, 'earningsDate');
      const exDate = extractYahooDate(text, 'exDividendDate');
      const paymentDate = extractYahooDate(text, 'dividendDate');
      const lastDivDate = extractYahooDate(text, 'lastDividendDate');
      const estimateMatch = text.match(/"isEarningsDateEstimate":(true|false)/);

      if (earningsDate && inRange(earningsDate, desde, hasta)) {
        events.push({
          titulo: `Presentación de resultados - ${company}`,
          descripcion: 'Fecha estimada de presentación de resultados',
          tipo: 'resultados',
          fecha: earningsDate,
          simbolo: row.simbolo,
          mercado: 'nyse',
          estimado: estimateMatch ? estimateMatch[1] === 'true' : true,
          fuente: 'yahoo',
          fuente_id: `yahoo:earnings:${row.simbolo}:${earningsDate}`,
          fuente_url: url,
        });
      }

      const dividendDates = new Set();
      if (exDate && inRange(exDate, desde, hasta)) {
        dividendDates.add(`ex:${exDate}`);
        events.push({
          titulo: `Fecha ex-dividendo - ${company}`,
          descripcion: paymentDate ? `Pago de dividendo programado: ${paymentDate}` : null,
          tipo: 'dividendos',
          fecha: exDate,
          simbolo: row.simbolo,
          mercado: 'nyse',
          estimado: false,
          fuente: 'yahoo',
          fuente_id: `yahoo:div-ex:${row.simbolo}:${exDate}`,
          fuente_url: url,
        });
      }
      if (paymentDate && inRange(paymentDate, desde, hasta)) {
        dividendDates.add(`pago:${paymentDate}`);
        events.push({
          titulo: `Entrega de dividendos - ${company}`,
          descripcion: exDate ? `Fecha ex-dividendo: ${exDate}` : null,
          tipo: 'dividendos',
          fecha: paymentDate,
          simbolo: row.simbolo,
          mercado: 'nyse',
          estimado: false,
          fuente: 'yahoo',
          fuente_id: `yahoo:div-pago:${row.simbolo}:${paymentDate}`,
          fuente_url: url,
        });
      }
      if (
        !paymentDate &&
        lastDivDate &&
        inRange(lastDivDate, desde, hasta) &&
        !dividendDates.has(`pago:${lastDivDate}`)
      ) {
        events.push({
          titulo: `Entrega de dividendos - ${company}`,
          descripcion: 'Último dividendo declarado',
          tipo: 'dividendos',
          fecha: lastDivDate,
          simbolo: row.simbolo,
          mercado: 'nyse',
          estimado: false,
          fuente: 'yahoo',
          fuente_id: `yahoo:div-pago:${row.simbolo}:${lastDivDate}`,
          fuente_url: url,
        });
      }
    } catch (err) {
      failures += 1;
      if (logger) logger(`Yahoo ${row.simbolo}: ${err.message}`);
    }
  }

  if (failures === rows.length && rows.length > 0) {
    throw new Error('Yahoo Finance no devolvio paginas de calendario');
  }
  if (logger) logger(`Yahoo: ${events.length} eventos en rango`);
  return events;
}

function secFilingUrl(cik, accession) {
  if (!accession) return `https://www.sec.gov/edgar/browse/?CIK=${Number(cik)}`;
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, '')}/`;
}

async function fetchSecEvents({ watchlist, desde, hasta, simbolos, logger }) {
  const rows = watchlist.filter(
    (row) => row.mercado === 'nyse' && allowedSymbol(row, simbolos)
  );
  if (rows.length === 0) return [];

  const tickers = await fetchJson(SEC_TICKERS_URL, {
    headers: { 'User-Agent': SEC_UA },
  });
  const cikBySymbol = new Map();
  for (const item of Object.values(tickers)) {
    if (item?.ticker && item?.cik_str) {
      cikBySymbol.set(String(item.ticker).toUpperCase(), String(item.cik_str).padStart(10, '0'));
    }
  }

  const events = [];
  let failures = 0;

  for (const row of rows) {
    const symbol = row.simbolo.toUpperCase();
    const cik = cikBySymbol.get(symbol);
    if (!cik) continue;
    try {
      await sleep(120);
      const json = await fetchJson(`${SEC_SUBMISSIONS_URL}${cik}.json`, {
        headers: { 'User-Agent': SEC_UA, Accept: 'application/json' },
      });
      const recent = json.filings?.recent;
      if (!recent) continue;
      const company = row.nombre || json.name || symbol;
      const count = recent.form?.length || 0;

      for (let i = 0; i < count; i += 1) {
        const form = recent.form[i];
        const fecha = recent.filingDate[i];
        const items = String(recent.items?.[i] || '');
        const accession = recent.accessionNumber?.[i];
        if (!inRange(fecha, desde, hasta)) continue;
        const url = secFilingUrl(cik, accession);
        if (form === '10-K' || form === '10-Q') {
          events.push({
            titulo: `Presentación de estados financieros (${form}) - ${company}`,
            descripcion: `Formulario SEC ${form}`,
            tipo: 'resultados',
            fecha,
            simbolo: row.simbolo,
            mercado: 'nyse',
            estimado: false,
            fuente: 'sec',
            fuente_id: `sec:${symbol}:${form}:${accession || fecha}`,
            fuente_url: url,
          });
        } else if (
          form === '8-K' &&
          items
            .split(',')
            .map((item) => item.trim())
            .includes('2.02')
        ) {
          events.push({
            titulo: `Publicación de resultados (8-K) - ${company}`,
            descripcion: 'Comunicado de resultados de operaciones (Item 2.02)',
            tipo: 'resultados',
            fecha,
            simbolo: row.simbolo,
            mercado: 'nyse',
            estimado: false,
            fuente: 'sec',
            fuente_id: `sec:${symbol}:8K:${accession || fecha}`,
            fuente_url: url,
          });
        }
      }
    } catch (err) {
      failures += 1;
      if (logger) logger(`SEC ${row.simbolo}: ${err.message}`);
    }
  }

  if (failures === rows.length && rows.length > 0) {
    throw new Error('SEC EDGAR no devolvio informacion');
  }
  if (logger) logger(`SEC EDGAR: ${events.length} eventos en rango`);
  return events;
}

function cookieHeader(res) {
  const list =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  return list.map((cookie) => cookie.split(';')[0]).join('; ');
}

function smvHiddenFields(html) {
  const out = {};
  for (const match of html.matchAll(/<input\b[^>]*>/gi)) {
    const tag = match[0];
    const type = (tag.match(/type="([^"]*)"/i) || [])[1] || 'text';
    const name = (tag.match(/name="([^"]*)"/i) || [])[1];
    const value = decodeHtml((tag.match(/value="([^"]*)"/i) || [])[1] || '');
    if (name && type.toLowerCase() === 'hidden' && name.startsWith('__')) {
      out[name] = value;
    }
  }
  return out;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseSmvOptions(html, selectName) {
  const re = new RegExp(
    `<select[^>]*name="${escapeRegex(selectName)}"[^>]*>([\\s\\S]*?)</select>`,
    'i'
  );
  const block = html.match(re)?.[1] || '';
  const options = [];
  for (const match of block.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/gi)) {
    options.push({ value: match[1], text: stripTags(match[2]) });
  }
  return options;
}

function normalizeCompanyName(value) {
  const stop = new Set([
    's',
    'a',
    'sa',
    'saa',
    'sac',
    'inc',
    'corp',
    'ltd',
    'co',
    'company',
    'the',
  ]);
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((token) => token && !stop.has(token))
    .join(' ')
    .trim();
}

function matchSmvCompany(nombre, options) {
  const target = normalizeCompanyName(nombre);
  if (!target) return null;
  let best = null;
  for (const option of options) {
    const normalized = normalizeCompanyName(option.text);
    if (!normalized) continue;
    if (normalized === target) return option;
    if (normalized.includes(target) || target.includes(normalized)) {
      const score = Math.min(normalized.length, target.length);
      if (!best || score > best.score) best = { ...option, score };
    }
  }
  return best;
}

async function smvGetPage(link) {
  const url = new URL(link, SMV_BASE).href;
  const res = await fetch(url, { headers: { 'User-Agent': SCRAPER_UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} en SMV`);
  return { url, html: await res.text(), cookie: cookieHeader(res) };
}

async function smvPostPage(link, extra, initialPage = null) {
  const page = initialPage || (await smvGetPage(link));
  const form = { ...smvHiddenFields(page.html), ...extra };
  const res = await fetch(page.url, {
    method: 'POST',
    headers: {
      'User-Agent': SCRAPER_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: page.cookie,
      Referer: page.url,
    },
    body: new URLSearchParams(form),
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en POST SMV`);
  return await res.text();
}

async function findSmvForm(links, formName, watchlist) {
  const candidates = links.filter((link) => link.includes(formName)).slice(0, 5);
  for (const link of candidates) {
    try {
      const page = await smvGetPage(link);
      const options = parseSmvOptions(
        page.html,
        'ctl00$MainContent$cboDenominacionSocial'
      );
      const matches = watchlist.filter((row) => matchSmvCompany(row.nombre, options));
      if (matches.length > 0) return { link, page, options };
    } catch {
      // try next token
    }
  }
  return null;
}

function classifySmvEvent(text) {
  const value = String(text || '').toLowerCase();
  if (value.includes('dividendo')) return 'dividendos';
  if (value.includes('junta') || value.includes('asamblea')) return 'juntas';
  if (
    value.includes('estado') ||
    value.includes('resultado') ||
    value.includes('informacion financiera') ||
    value.includes('información financiera') ||
    value.includes('memoria') ||
    value.includes('discusion de la gerencia') ||
    value.includes('discusión de la gerencia')
  ) {
    return 'resultados';
  }
  return 'otros';
}

function parseSmvHechos(html, simbolo, nombre, desde, hasta) {
  const events = [];
  const blocks = [...html.matchAll(/<tr[^>]*>[\s\S]*?<\/tr>/gi)]
    .map((match) => match[0])
    .filter((block) => /titulo-empresa-azul/i.test(block));

  for (const block of blocks) {
    const expMatch = block.match(
      /EXP\.?\s*([0-9A-Za-z-]+)\s+DEL\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+(\d{1,2}:\d{2})/i
    );
    const agreementDate = block.match(/Fecha de acuerdo:<\/strong>\s*([^<]+)/i);
    const fecha =
      parseDmyToIso(expMatch?.[2] || '') || parseDmyToIso(agreementDate?.[1] || '');
    if (!inRange(fecha, desde, hasta)) continue;
    const title = stripTags(block.match(/class="card-title"[^>]*>([\s\S]*?)<\/h5>/i)?.[1] || '');
    const description = stripTags(block.match(/class="card-text"[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
    const link = decodeHtml(
      block.match(/href="([^"]*documento\.aspx\?vidDoc=[^"]+)"/i)?.[1] || ''
    );
    const expediente = expMatch?.[1] || `${fecha}:${title}`;
    const cleanTitle = title.replace(/\s*DESCARGAR PLANTILLA.*$/i, '').trim();
    const tipo = classifySmvEvent(`${cleanTitle} ${description}`);
    events.push({
      titulo: cleanTitle || `Hecho de importancia - ${nombre}`,
      descripcion: description || null,
      tipo,
      fecha,
      simbolo,
      mercado: 'bvl',
      estimado: false,
      fuente: 'smv',
      fuente_id: `smv:hecho:${simbolo}:${expediente}`,
      fuente_url: link || null,
    });
  }
  return events;
}

function parseSmvTableRows(html) {
  return [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => ({
    html: match[0],
    text: stripTags(match[1]),
  }));
}

function parseSmvDividendos(html, simbolo, nombre, desde, hasta) {
  const events = [];
  for (const row of parseSmvTableRows(html)) {
    const fecha = parseDmyToIso(row.text);
    if (!inRange(fecha, desde, hasta)) continue;
    events.push({
      titulo: `Supervisión de dividendos - ${nombre}`,
      descripcion: 'Registro de dividendos en la SMV',
      tipo: 'dividendos',
      fecha,
      simbolo,
      mercado: 'bvl',
      estimado: false,
      fuente: 'smv',
      fuente_id: `smv:dividendo:${simbolo}:${fecha}`,
      fuente_url: null,
    });
  }
  return events;
}

function parseSmvInformacionFinanciera(html, simbolo, nombre, desde, hasta) {
  const events = [];
  for (const row of parseSmvTableRows(html)) {
    if (!/Estados Financieros/i.test(row.text)) continue;
    const fecha = parseDmyToIso(row.text);
    if (!inRange(fecha, desde, hasta)) continue;
    const exp = (row.text.match(/\b(20\d{7,})\b/) || [])[1] || fecha;
    events.push({
      titulo: `Presentación de estados financieros - ${nombre}`,
      descripcion: `Información financiera presentada ante la SMV (Expediente ${exp})`,
      tipo: 'resultados',
      fecha,
      simbolo,
      mercado: 'bvl',
      estimado: false,
      fuente: 'smv',
      fuente_id: `smv:info:${simbolo}:${exp}`,
      fuente_url: null,
    });
  }
  return events;
}

async function fetchSmvEvents({ watchlist, desde, hasta, simbolos, logger }) {
  const rows = watchlist.filter(
    (row) => row.mercado === 'bvl' && allowedSymbol(row, simbolos)
  );
  if (rows.length === 0) return [];

  const home = await fetchText(SMV_BASE, {}, 25000);
  const links = [
    ...new Set(
      [...home.matchAll(/href="([^"]*Frm_[^"]+)"/g)].map((match) =>
        match[1].replace(/&amp;/g, '&')
      )
    ),
  ];
  const events = [];
  let formErrors = 0;

  const hechosForm = await findSmvForm(links, 'Frm_HechosDeImportancia', rows);
  if (hechosForm) {
    for (const row of rows) {
      const option = matchSmvCompany(row.nombre, hechosForm.options);
      if (!option) continue;
      try {
        await sleep(120);
        const html = await smvPostPage(
          hechosForm.link,
          {
            'ctl00$MainContent$cboDenominacionSocial': option.value,
            'ctl00$MainContent$Tipo': 'HI',
            'ctl00$MainContent$txtFechDesde': formatIsoToDmy(desde),
            'ctl00$MainContent$txtFechHasta': formatIsoToDmy(hasta),
            'ctl00$MainContent$btnBuscar': 'Buscar',
          },
          row === rows[0] ? hechosForm.page : null
        );
        events.push(...parseSmvHechos(html, row.simbolo, row.nombre, desde, hasta));
      } catch (err) {
        if (logger) logger(`SMV hechos ${row.simbolo}: ${err.message}`);
      }
    }
  } else {
    formErrors += 1;
  }

  const dividendosForm = await findSmvForm(links, 'Frm_SupDividendos', rows);
  if (dividendosForm) {
    for (const row of rows) {
      const option = matchSmvCompany(row.nombre, dividendosForm.options);
      if (!option) continue;
      try {
        await sleep(120);
        const html = await smvPostPage(
          dividendosForm.link,
          {
            'ctl00$MainContent$cboDenominacionSocial': option.value,
            'ctl00$MainContent$btnBuscar': 'Buscar',
          },
          row === rows[0] ? dividendosForm.page : null
        );
        events.push(...parseSmvDividendos(html, row.simbolo, row.nombre, desde, hasta));
      } catch (err) {
        if (logger) logger(`SMV dividendos ${row.simbolo}: ${err.message}`);
      }
    }
  } else {
    formErrors += 1;
  }

  const infoForm = await findSmvForm(links, 'Frm_InformacionFinanciera', rows);
  if (infoForm) {
    const years = parseSmvOptions(infoForm.page.html, 'ctl00$MainContent$cboAnio')
      .map((option) => Number(option.value))
      .filter((year) => Number.isFinite(year) && year >= 1900);
    const startYear = Number(desde.slice(0, 4));
    const endYear = Number(hasta.slice(0, 4));
    const targetYears = years.filter((year) => year >= startYear && year <= endYear);

    for (const year of targetYears) {
      for (const row of rows) {
        const option = matchSmvCompany(row.nombre, infoForm.options);
        if (!option) continue;
        try {
          await sleep(120);
          const html = await smvPostPage(infoForm.link, {
            'ctl00$MainContent$cboDenominacionSocial': option.value,
            'ctl00$MainContent$cboAnio': String(year),
            'ctl00$MainContent$cbBuscar': 'Buscar',
          });
          events.push(
            ...parseSmvInformacionFinanciera(html, row.simbolo, row.nombre, desde, hasta)
          );
        } catch (err) {
          if (logger) logger(`SMV info ${row.simbolo} ${year}: ${err.message}`);
        }
      }
    }
  } else {
    formErrors += 1;
  }

  if (formErrors === 3) throw new Error('No se encontraron formularios SMV accesibles');
  if (logger) logger(`SMV: ${events.length} eventos en rango`);
  return events;
}

function bvlSearchName(value) {
  const suffix = new Set([
    'sa',
    'saa',
    'sac',
    'inc',
    'corp',
    'corporation',
    'ltd',
    'limited',
    'company',
    'co',
    'the',
    'class',
    'plc',
    'llc',
    'holdings',
    'holding',
    'group',
    'trust',
    'etf',
  ]);
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !suffix.has(token.toLowerCase()))
    .join(' ')
    .trim();
}

async function findBvlIssuer(searchTerm) {
  const matches = await fetchJson(
    `${BVL_API_BASE}/issuers/search`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstLetter: '',
        sectorCode: '',
        companyName: searchTerm,
      }),
    },
    20000
  );
  return Array.isArray(matches) ? matches : [];
}

async function fetchBvlIssuerCode(row, logger) {
  const terms = [row.simbolo, bvlSearchName(row.nombre)].filter(
    (term, index, list) => term && list.indexOf(term) === index
  );
  const symbol = row.simbolo.toUpperCase();
  const target = normalizeCompanyName(row.nombre);

  for (const term of terms) {
    try {
      const matches = await findBvlIssuer(term);
      const exact = matches.find((item) =>
        (item.stock || []).some((stock) => String(stock).toUpperCase() === symbol)
      );
      if (exact?.companyCode) return exact;
      const byName = matches.find(
        (item) => normalizeCompanyName(item.companyName) === target
      );
      if (byName?.companyCode) return byName;
    } catch (err) {
      if (logger) logger(`BVL busqueda ${row.simbolo}: ${err.message}`);
    }
  }
  return null;
}

async function fetchBvlEvents({ watchlist, desde, hasta, simbolos, logger }) {
  const rows = watchlist.filter(
    (row) => row.mercado === 'bvl' && allowedSymbol(row, simbolos)
  );
  if (rows.length === 0) return [];

  const events = [];
  for (const row of rows) {
    const issuer = await fetchBvlIssuerCode(row, logger);
    if (!issuer) continue;
    const companyCode = issuer.companyCode;
    const companyName = issuer.companyName || row.nombre;
    try {
      await sleep(100);
      const instruments = await fetchJson(
        `${BVL_API_BASE}/issuers/${encodeURIComponent(companyCode)}/value`,
        { headers: { Accept: 'application/json' } },
        20000
      );
      if (!Array.isArray(instruments)) continue;
      const symbol = row.simbolo.toUpperCase();
      const matching = instruments.filter(
        (item) => String(item.nemonico || '').toUpperCase() === symbol
      );
      for (const item of matching) {
        for (const benefit of item.listBenefit || []) {
          const fecha = String(benefit.dateDelivery || '').slice(0, 10);
          if (!inRange(fecha, desde, hasta)) continue;
          const isCashDividend = benefit.benefitType === 'DE';
          const tipo = isCashDividend ? 'dividendos' : 'otros';
          const titulo = isCashDividend
            ? `Entrega de dividendos - ${companyName}`
            : `Entrega de beneficio (${benefit.benefitType || 'corporativo'}) - ${companyName}`;
          const valor = [benefit.coin, benefit.benefitValue]
            .filter((part) => part !== null && part !== undefined && part !== '')
            .join(' ');
          const fechas = [
            benefit.dateAgreement ? `acuerdo ${formatIsoToDmy(String(benefit.dateAgreement).slice(0, 10))}` : null,
            benefit.dateCut ? `corte ${formatIsoToDmy(String(benefit.dateCut).slice(0, 10))}` : null,
            benefit.dateRegistry ? `registro ${formatIsoToDmy(String(benefit.dateRegistry).slice(0, 10))}` : null,
          ].filter(Boolean);
          const descripcion = [
            valor ? `${valor} por accion` : null,
            fechas.join(' · ') || null,
          ]
            .filter(Boolean)
            .join(' · ');
          events.push({
            titulo,
            descripcion: descripcion || 'Beneficio declarado ante la BVL',
            tipo,
            fecha,
            simbolo: row.simbolo,
            mercado: 'bvl',
            estimado: false,
            fuente: 'bvl',
            fuente_id: `bvl:beneficio:${row.simbolo}:${benefit.benefitType}:${fecha}:${benefit.benefitValue}`,
            fuente_url: `https://www.bvl.com.pe/emisores/detalle?companyCode=${encodeURIComponent(companyCode)}`,
          });
        }
      }
    } catch (err) {
      if (logger) logger(`BVL beneficios ${row.simbolo}: ${err.message}`);
    }
  }
  if (logger) logger(`BVL: ${events.length} eventos en rango`);
  return events;
}

function dedupeEvents(events) {
  const map = new Map();
  for (const event of events) {
    if (!event || !event.fecha || !event.fuente || !event.fuente_id) continue;
    map.set(`${event.fuente}:${event.fuente_id}`, event);
  }
  return [...map.values()];
}

module.exports = {
  fetchAlphaVantageEvents,
  fetchYahooEvents,
  fetchSecEvents,
  fetchSmvEvents,
  fetchBvlEvents,
  dedupeEvents,
};
