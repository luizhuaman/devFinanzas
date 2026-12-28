const crypto = require('node:crypto');
const YahooFinance = require('yahoo-finance2').default;
const { query, withTransaction } = require('../config/db');

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

function numero(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function aFecha(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const ms = value > 1e12 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fechaIso(value) {
  const date = aFecha(value);
  return date ? date.toISOString().slice(0, 10) : null;
}

function hashJson(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

function normalizarError(err) {
  return err?.message || String(err);
}

async function conReintento(fn, intentos = 2) {
  let lastError;
  for (let i = 0; i < intentos; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < intentos - 1) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
}

function ordenarPorFecha(records) {
  return [...records].sort((a, b) => {
    const ta = aFecha(a?.date)?.getTime() || 0;
    const tb = aFecha(b?.date)?.getTime() || 0;
    return ta - tb;
  });
}

function normalizarPeriodo(record, tipo) {
  const fecha = fechaIso(record?.date);
  const operativo = numero(record?.operatingIncome);
  const dna = numero(record?.depreciationAndAmortization);
  const ebitda = operativo !== null && dna !== null ? operativo + dna : numero(record?.normalizedEBITDA);
  const ocf = numero(record?.operatingCashFlow);
  const capex = numero(record?.capitalExpenditure);
  const fcf = ocf !== null && capex !== null ? ocf - Math.abs(capex) : numero(record?.freeCashFlow);
  return {
    tipo,
    fecha_inicio: null,
    fecha_fin: fecha,
    datos: {
      ingresos: numero(record?.operatingRevenue),
      ebitda,
      ebit: operativo,
      utilidad_neta: numero(record?.netIncome),
      fcf,
      ocf,
      capex,
      d_a: dna,
      impuesto: numero(record?.taxProvision),
      pretax: numero(record?.pretaxIncome),
      deuda_total: numero(record?.totalDebt),
      caja: numero(record?.cashAndCashEquivalents),
      patrimonio: numero(record?.stockholdersEquity),
      acciones: numero(record?.ordinarySharesNumber),
    },
  };
}

function ultimoConDatos(records) {
  const conIngresos = records.filter(
    (item) =>
      numero(item?.operatingRevenue) !== null ||
      numero(item?.operatingIncome) !== null ||
      numero(item?.netIncome) !== null
  );
  return conIngresos[conIngresos.length - 1] || records[records.length - 1] || null;
}

async function obtenerYahoo(symbol) {
  const modules = [
    'price',
    'summaryDetail',
    'defaultKeyStatistics',
    'financialData',
    'assetProfile',
    'earningsTrend',
    'recommendationTrend',
  ];
  const opcionesPeriodo = {
    period1: '2021-01-01',
    period2: new Date(),
    module: 'all',
  };
  const [quoteSummary, annualRaw, quarterlyRaw, trailingRaw] = await Promise.all([
    conReintento(() => yf.quoteSummary(symbol, { modules })),
    conReintento(() =>
      yf.fundamentalsTimeSeries(
        symbol,
        { ...opcionesPeriodo, type: 'annual' },
        { validateResult: false }
      )
    ),
    conReintento(() =>
      yf.fundamentalsTimeSeries(
        symbol,
        { ...opcionesPeriodo, type: 'quarterly' },
        { validateResult: false }
      )
    ),
    conReintento(() =>
      yf.fundamentalsTimeSeries(
        symbol,
        { ...opcionesPeriodo, type: 'trailing' },
        { validateResult: false }
      )
    ),
  ]);

  const annual = ordenarPorFecha(annualRaw || []).slice(-5);
  const quarterly = ordenarPorFecha(quarterlyRaw || []).slice(-8);
  const trailing = ordenarPorFecha(trailingRaw || []);
  return { quoteSummary, annual, quarterly, trailing };
}

function estimarCrecimiento(quoteSummary, ingresos) {
  const trends = quoteSummary?.earningsTrend?.trend || [];
  const unoAnio = trends.find((item) => item.period === '+1y') || trends.find((item) => item.period === '0y');
  const revenueEstimate = numero(unoAnio?.revenueEstimate?.avg);
  if (!(revenueEstimate > 0) || !(ingresos > 0)) return null;
  return revenueEstimate / ingresos - 1;
}

function fechaUltimoTrimestre(quoteSummary) {
  const trends = quoteSummary?.earningsTrend?.trend || [];
  const actual = trends.find((item) => item.period === '0q');
  const fin = aFecha(actual?.endDate);
  if (!fin) return null;
  if (fin.getTime() <= Date.now()) return fin.toISOString().slice(0, 10);
  const anterior = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() - 3, fin.getUTCDate()));
  return anterior.toISOString().slice(0, 10);
}

function normalizarFundamentales(symbol, payload) {
  const qs = payload.quoteSummary || {};
  const price = qs.price || {};
  const summaryDetail = qs.summaryDetail || {};
  const keyStats = qs.defaultKeyStatistics || {};
  const financial = qs.financialData || {};
  const profile = qs.assetProfile || {};
  const trendsRecomendacion = qs.recommendationTrend?.trend || [];
  const trendActual =
    trendsRecomendacion.find((item) => item.period === '0m') || trendsRecomendacion[0] || null;

  const ttm = ultimoConDatos(payload.trailing || []);
  const ultimoTrimestre = payload.quarterly?.[payload.quarterly.length - 1] || null;
  const ultimoAnual = payload.annual?.[payload.annual.length - 1] || null;

  const ingresosTrailing = numero(ttm?.operatingRevenue);
  const ingresosFinancieros = numero(financial.totalRevenue);
  const usaFinancieros =
    ingresosFinancieros !== null &&
    (ingresosTrailing === null ||
      !(ingresosTrailing > 0) ||
      Math.abs(ingresosFinancieros - ingresosTrailing) / Math.max(Math.abs(ingresosFinancieros), 1) >
        0.02);
  const ingresos = usaFinancieros ? ingresosFinancieros : ingresosTrailing ?? ingresosFinancieros;

  const margenOperativo = numero(financial.operatingMargins);
  const margenNeto = numero(financial.profitMargins);
  const ebitTrailing = numero(ttm?.operatingIncome);
  const ebit =
    usaFinancieros && margenOperativo !== null && ingresos !== null
      ? margenOperativo * ingresos
      : ebitTrailing ??
        (margenOperativo !== null && ingresos !== null ? margenOperativo * ingresos : null);

  const ocfTrailing = numero(ttm?.operatingCashFlow);
  const capexTrailing = numero(ttm?.capitalExpenditure);
  const ocf = usaFinancieros
    ? numero(financial.operatingCashflow) ?? ocfTrailing
    : ocfTrailing ?? numero(financial.operatingCashflow);

  let dna;
  let ebitda;
  let utilidadNeta;
  let capex;
  let fcf;

  if (usaFinancieros) {
    ebitda = numero(financial.ebitda) ?? (ebit !== null && numero(ttm?.depreciationAndAmortization) !== null
      ? ebit + numero(ttm?.depreciationAndAmortization)
      : null);
    dna =
      ebitda !== null && ebit !== null
        ? ebitda - ebit
        : numero(ttm?.depreciationAndAmortization);
    utilidadNeta =
      margenNeto !== null && ingresos !== null
        ? margenNeto * ingresos
        : numero(ttm?.netIncome);
    let ratioCapex = null;
    if (ocfTrailing > 0 && capexTrailing !== null) {
      ratioCapex = Math.min(0.95, Math.max(0, Math.abs(capexTrailing) / ocfTrailing));
    }
    const fcfFinanciero = numero(financial.freecashflow);
    if (ocf !== null && ratioCapex !== null) {
      fcf = ocf * (1 - ratioCapex);
    } else {
      fcf = numero(ttm?.freeCashFlow) ?? (fcfFinanciero !== null && (ocf === null || fcfFinanciero <= ocf * 1.05) ? fcfFinanciero : null);
    }
    capex = ocf !== null && fcf !== null ? -(ocf - fcf) : capexTrailing;
  } else {
    dna = numero(ttm?.depreciationAndAmortization);
    ebitda =
      ebit !== null && dna !== null
        ? ebit + dna
        : (numero(ttm?.normalizedEBITDA) ?? numero(financial.ebitda));
    if (dna === null && ebitda !== null && ebit !== null) dna = ebitda - ebit;
    utilidadNeta =
      numero(ttm?.netIncome) ??
      (margenNeto !== null && ingresos !== null ? margenNeto * ingresos : null);
    capex = capexTrailing;
    fcf =
      ocf !== null && capex !== null
        ? ocf - Math.abs(capex)
        : (numero(ttm?.freeCashFlow) ?? numero(financial.freecashflow));
  }

  const precio = numero(price.regularMarketPrice) ?? numero(financial.currentPrice);
  const marketCap = numero(price.marketCap);
  const acciones =
    numero(keyStats.sharesOutstanding) ??
    numero(ultimoTrimestre?.ordinarySharesNumber) ??
    numero(ultimoAnual?.ordinarySharesNumber) ??
    (marketCap !== null && precio > 0 ? marketCap / precio : null);

  const cajaInversiones =
    numero(financial.totalCash) ??
    numero(ultimoTrimestre?.cashAndCashEquivalents) ??
    numero(ultimoAnual?.cashAndCashEquivalents);
  const deudaTotal =
    numero(financial.totalDebt) ??
    numero(ultimoTrimestre?.totalDebt) ??
    numero(ultimoAnual?.totalDebt);
  const bookValue = numero(keyStats.bookValue);
  const patrimonio =
    bookValue !== null && acciones > 0
      ? bookValue * acciones
      : (numero(ultimoTrimestre?.stockholdersEquity) ?? numero(ultimoAnual?.stockholdersEquity) ?? null);

  let eps = numero(keyStats.trailingEps);
  if (eps === null && utilidadNeta !== null && acciones > 0) eps = utilidadNeta / acciones;
  const valorContablePorAccion =
    bookValue !== null
      ? bookValue
      : patrimonio !== null && acciones > 0
        ? patrimonio / acciones
        : null;
  const ingresosPorAccion =
    ingresos !== null && acciones > 0 ? ingresos / acciones : numero(financial.revenuePerShare);

  const impuesto = numero(ttm?.taxProvision);
  const pretax = numero(ttm?.pretaxIncome);
  let tasaImpuesto = 0.21;
  if (impuesto !== null && pretax !== null && pretax > 0) {
    const tasa = impuesto / pretax;
    if (tasa >= 0 && tasa <= 0.5) tasaImpuesto = tasa;
  }

  const periodoFin = usaFinancieros
    ? fechaUltimoTrimestre(qs) ||
      fechaIso(ttm?.date) ||
      fechaIso(ultimoTrimestre?.date) ||
      fechaIso(ultimoAnual?.date)
    : fechaIso(ttm?.date) ||
      fechaIso(ultimoTrimestre?.date) ||
      fechaIso(ultimoAnual?.date);
  const fechaPrecio = price.regularMarketTime
    ? aFecha(price.regularMarketTime)?.toISOString() || null
    : null;

  const periodos = [
    ...payload.annual.map((item) => normalizarPeriodo(item, 'anual')),
    ...payload.quarterly.map((item) => normalizarPeriodo(item, 'trimestral')),
    ...(ttm || usaFinancieros
      ? [
          {
            tipo: 'ttm',
            fecha_inicio: null,
            fecha_fin: periodoFin,
            datos: {
              ingresos,
              ebitda,
              ebit,
              utilidad_neta: utilidadNeta,
              fcf,
              ocf,
              capex,
              d_a: dna,
              impuesto: impuesto ?? null,
              pretax: pretax ?? null,
              deuda_total: deudaTotal,
              caja: cajaInversiones,
              patrimonio,
              acciones,
            },
          },
        ]
      : []),
  ];

  const datos = {
    simbolo: symbol,
    nombre: price.longName || price.shortName || symbol,
    moneda: price.currency || 'USD',
    moneda_financiera: financial.financialCurrency || price.currency || 'USD',
    sector: profile.sector || null,
    industria: profile.industry || null,
    precio,
    fecha_precio: fechaPrecio,
    market_cap: marketCap,
    enterprise_value: numero(keyStats.enterpriseValue),
    ingresos,
    ebitda,
    ebit,
    utilidad_neta: utilidadNeta,
    eps,
    fcf,
    ocf,
    capex,
    d_a: dna,
    caja_inversiones: cajaInversiones,
    deuda_total: deudaTotal,
    patrimonio,
    acciones,
    ingresos_por_accion: ingresosPorAccion,
    valor_contable_por_accion: valorContablePorAccion,
    tasa_impuesto: tasaImpuesto,
    beta: numero(keyStats.beta) ?? 1,
    crecimiento_estimado: estimarCrecimiento(qs, ingresos),
    periodo_fin: periodoFin,
    periodo_tipo: 'TTM',
    ttm_origen: usaFinancieros ? 'financialData' : 'timeseries',
    fuente: 'Yahoo Finance',
    dividend_rate: numero(summaryDetail.dividendRate),
    analista_objetivo_medio: numero(financial.targetMeanPrice),
    analista_objetivo_bajo: numero(financial.targetLowPrice),
    analista_objetivo_alto: numero(financial.targetHighPrice),
    analista_objetivo_mediana: numero(financial.targetMedianPrice),
    analista_numero: numero(financial.numberOfAnalystOpinions),
    analista_recomendacion: financial.recommendationKey || null,
    analista_recomendacion_media: numero(financial.recommendationMean),
    analista_conteo: trendActual
      ? {
          strongBuy: numero(trendActual.strongBuy) ?? 0,
          buy: numero(trendActual.buy) ?? 0,
          hold: numero(trendActual.hold) ?? 0,
          sell: numero(trendActual.sell) ?? 0,
          strongSell: numero(trendActual.strongSell) ?? 0,
        }
      : null,
  };

  const hashDatos = { ...datos };
  delete hashDatos.precio;
  delete hashDatos.fecha_precio;
  delete hashDatos.market_cap;
  delete hashDatos.enterprise_value;
  delete hashDatos.nombre;

  const hash = hashJson({
    fuente: 'Yahoo Finance',
    datos: hashDatos,
    periodos: periodos.map((p) => ({
      tipo: p.tipo,
      fecha_fin: p.fecha_fin,
      datos: p.datos,
    })),
  });

  const raw = {
    quoteSummary: qs,
    trailing: payload.trailing || [],
    annual: payload.annual || [],
    quarterly: payload.quarterly || [],
  };

  return { datos, periodos, hash, raw, precio, nombre: datos.nombre, moneda: datos.moneda };
}

async function syncFundamentoSimbolo({
  mercado = 'nyse',
  simbolo,
  fechaCorte = null,
  logger = null,
}) {
  const symbol = String(simbolo || '').trim().toUpperCase();
  if (!symbol) throw new Error('Simbolo requerido');
  if (mercado !== 'nyse') {
    return {
      mercado,
      simbolo: symbol,
      estado: 'no_soportado',
      detalle: 'Solo Yahoo Finance para NYSE en esta fase',
    };
  }

  const payload = await obtenerYahoo(symbol);
  const normalizado = normalizarFundamentales(symbol, payload);
  const { rows: previas } = await query(
    `SELECT * FROM fundamentales_snapshots
     WHERE mercado = $1 AND simbolo = $2 AND vigente = true
     ORDER BY created_at DESC LIMIT 1`,
    [mercado, symbol]
  );
  const previa = previas[0] || null;
  if (previa && previa.hash === normalizado.hash) {
    return {
      mercado,
      simbolo: symbol,
      estado: 'sin_cambios',
      snapshotId: previa.id,
      hash: previa.hash,
      periodo_fin: fechaIso(previa.periodo_fin),
    };
  }

  const fecha = fechaCorte || hoyIso();
  const periodoFin = normalizado.datos.periodo_fin || null;
  let tipo = 'original';
  if (previa) {
    tipo =
      previa.periodo_fin && fechaIso(previa.periodo_fin) === periodoFin
        ? 'correccion_proveedor'
        : 'actualizacion';
  }

  const snapshot = await withTransaction(async (client) => {
    if (previa) {
      await client.query(
        'UPDATE fundamentales_snapshots SET vigente = false WHERE id = $1',
        [previa.id]
      );
    }
    const { rows } = await client.query(
      `INSERT INTO fundamentales_snapshots (
         mercado, simbolo, fecha_corte, periodo_fin, moneda,
         fuente, fuente_url, fuente_fecha, datos, raw, hash,
         tipo, reemplaza_id, vigente
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, true)
       RETURNING *`,
      [
        mercado,
        symbol,
        fecha,
        periodoFin,
        normalizado.moneda,
        'Yahoo Finance',
        `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/financials`,
        fecha,
        JSON.stringify(normalizado.datos),
        JSON.stringify(normalizado.raw),
        normalizado.hash,
        tipo,
        previa?.id || null,
      ]
    );
    const inserted = rows[0];
    for (const periodo of normalizado.periodos) {
      await client.query(
        `INSERT INTO fundamentales_periodos
           (snapshot_id, tipo, fecha_inicio, fecha_fin, datos)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          inserted.id,
          periodo.tipo,
          periodo.fecha_inicio,
          periodo.fecha_fin,
          JSON.stringify(periodo.datos),
        ]
      );
    }
    return inserted;
  });

  if (logger) {
    logger(`${symbol}: snapshot ${tipo} ${periodoFin || fecha}`);
  }
  return {
    mercado,
    simbolo: symbol,
    estado: 'insertado',
    tipo,
    snapshotId: snapshot.id,
    hash: snapshot.hash,
    periodo_fin: periodoFin,
  };
}

async function syncFundamentos({
  mercado = 'nyse',
  simbolos = null,
  fechaCorte = null,
  logger = console.log,
  concurrencia = Number(process.env.FUNDAMENTALS_SYNC_CONCURRENCY || 2),
} = {}) {
  if (!['nyse', 'bvl'].includes(mercado)) throw new Error('Mercado invalido');
  const filtro = Array.isArray(simbolos) && simbolos.length > 0
    ? simbolos.map((item) => String(item).trim().toUpperCase()).filter(Boolean)
    : null;
  const { rows } = await query(
    `SELECT simbolo FROM mercado_simbolos
     WHERE mercado = $1 ${filtro ? 'AND simbolo = ANY($2)' : ''}
     ORDER BY orden ASC, simbolo ASC`,
    filtro ? [mercado, filtro] : [mercado]
  );

  const resultados = [];
  let cursor = 0;
  const total = rows.length;
  const workers = Math.max(1, Math.min(Number(concurrencia) || 1, 4));
  async function worker() {
    while (cursor < rows.length) {
      const item = rows[cursor];
      cursor += 1;
      try {
        const result = await syncFundamentoSimbolo({
          mercado,
          simbolo: item.simbolo,
          fechaCorte,
          logger,
        });
        resultados.push(result);
      } catch (err) {
        const message = normalizarError(err);
        if (logger) logger(`${item.simbolo}: error ${message}`);
        resultados.push({ mercado, simbolo: item.simbolo, estado: 'error', error: message });
      }
    }
  }

  if (rows.length > 0) {
    await Promise.all(Array.from({ length: workers }, () => worker()));
  }

  const errores = resultados.filter((item) => item.estado === 'error');
  const insertados = resultados.filter((item) => item.estado === 'insertado');
  const sinCambios = resultados.filter((item) => item.estado === 'sin_cambios');
  await query(
    `INSERT INTO valoracion_sync_log
       (tipo, mercado, simbolos, insertados, actualizados, errores, detalle)
     VALUES ('fundamentales', $1, $2, $3, 0, $4::jsonb, $5::jsonb)`,
    [
      mercado,
      total,
      insertados.length,
      JSON.stringify(errores),
      JSON.stringify({ sin_cambios: sinCambios.length }),
    ]
  );

  if (logger) {
    logger(
      `Fundamentales ${mercado}: ${insertados.length} insertados, ${sinCambios.length} sin cambios, ${errores.length} errores`
    );
  }
  return {
    mercado,
    total,
    insertados: insertados.length,
    sinCambios: sinCambios.length,
    errores,
    resultados,
  };
}

module.exports = {
  syncFundamentoSimbolo,
  syncFundamentos,
  normalizarFundamentales,
  obtenerYahoo,
};
