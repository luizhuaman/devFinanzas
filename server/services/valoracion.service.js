const crypto = require('node:crypto');
const { query, withTransaction } = require('../config/db');
const {
  METRICAS,
  DEFAULTS,
  BENCHMARK_SEED,
  SIMBOLOS_SIN_VALORACION,
} = require('../config/valoracion');
const { calcularModelos, redondear } = require('./valoracionModelos');

const MERCADOS = ['nyse', 'bvl'];
const METODOLOGIA_VERSION = 'ttm-v2';
const SIN_VALORACION = new Set((SIMBOLOS_SIN_VALORACION || []).map((s) => String(s).toUpperCase()));
const CAMPOS_ESCALARES = ['wacc', 'crecimiento', 'crecimiento_terminal', 'margen_fcf', 'margen_ebitda'];
const CAMPOS_MULTIPLOS = ['pe', 'ps', 'pb', 'ev_ebitda', 'ev_ebit', 'ev_revenue'];
const CAMPOS_SALIDA = ['ev_revenue', 'ev_ebitda'];

function errorValidacion(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

function fechaIso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function aNumero(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function hashJson(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function normalizarOverrides(overrides) {
  if (overrides === null || overrides === undefined) return {};
  if (typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw errorValidacion('Los supuestos deben ser un objeto');
  }
  const result = {};
  const permitidos = new Set([...CAMPOS_ESCALARES, 'multiplos', 'multiplos_salida']);
  for (const key of Object.keys(overrides)) {
    if (!permitidos.has(key)) throw errorValidacion(`Supuesto no permitido: ${key}`);
  }
  for (const key of CAMPOS_ESCALARES) {
    if (overrides[key] === undefined) continue;
    const n = aNumero(overrides[key]);
    if (n === null) throw errorValidacion(`Valor invalido para ${key}`);
    result[key] = n;
  }
  if (overrides.multiplos !== undefined) {
    if (
      overrides.multiplos === null ||
      typeof overrides.multiplos !== 'object' ||
      Array.isArray(overrides.multiplos)
    ) {
      throw errorValidacion('multiplos debe ser un objeto');
    }
    result.multiplos = {};
    for (const key of Object.keys(overrides.multiplos)) {
      if (!CAMPOS_MULTIPLOS.includes(key)) {
        throw errorValidacion(`Multiplo no permitido: ${key}`);
      }
      const n = aNumero(overrides.multiplos[key]);
      if (n === null) throw errorValidacion(`Valor invalido para multiplo ${key}`);
      result.multiplos[key] = n;
    }
  }
  if (overrides.multiplos_salida !== undefined) {
    if (
      overrides.multiplos_salida === null ||
      typeof overrides.multiplos_salida !== 'object' ||
      Array.isArray(overrides.multiplos_salida)
    ) {
      throw errorValidacion('multiplos_salida debe ser un objeto');
    }
    result.multiplos_salida = {};
    for (const key of Object.keys(overrides.multiplos_salida)) {
      if (!CAMPOS_SALIDA.includes(key)) {
        throw errorValidacion(`Multiplo de salida no permitido: ${key}`);
      }
      const n = aNumero(overrides.multiplos_salida[key]);
      if (n === null) throw errorValidacion(`Valor invalido para salida ${key}`);
      result.multiplos_salida[key] = n;
    }
  }
  return result;
}

function validarRangos(supuestos, { validarMargenes = true } = {}) {
  const wacc = aNumero(supuestos.wacc);
  const crecimiento = aNumero(supuestos.crecimiento);
  const terminal = aNumero(supuestos.crecimiento_terminal);
  const margenFcf = aNumero(supuestos.margen_fcf);
  const margenEbitda = aNumero(supuestos.margen_ebitda);

  if (!(wacc > 0) || wacc > 0.5) throw errorValidacion('WACC debe estar entre 0% y 50%');
  if (crecimiento === null || crecimiento < -0.5 || crecimiento > 1) {
    throw errorValidacion('Crecimiento de ingresos debe estar entre -50% y 100%');
  }
  if (terminal === null || terminal < -0.1 || terminal > 0.15) {
    throw errorValidacion('Crecimiento terminal debe estar entre -10% y 15%');
  }
  if (wacc <= terminal) throw errorValidacion('WACC debe ser mayor al crecimiento terminal');
  if (validarMargenes && margenFcf !== null && (margenFcf < -5 || margenFcf > 5)) {
    throw errorValidacion('Margen FCF debe estar entre -500% y 500%');
  }
  if (validarMargenes && margenEbitda !== null && (margenEbitda < -5 || margenEbitda > 5)) {
    throw errorValidacion('Margen EBITDA debe estar entre -500% y 500%');
  }

  const validarMultiplos = (obj, claves, etiqueta) => {
    for (const key of claves) {
      const n = aNumero(obj?.[key]);
      if (!(n > 0) || n > 100) {
        throw errorValidacion(`${etiqueta} ${key} debe estar entre 0 y 100`);
      }
    }
  };
  validarMultiplos(supuestos.multiplos, CAMPOS_MULTIPLOS, 'Multiplo');
  validarMultiplos(supuestos.multiplos_salida, CAMPOS_SALIDA, 'Multiplo de salida');
}

function benchmarkScopeKey(row) {
  return [
    row.mercado || '',
    row.simbolo || '',
    row.industria || '',
    row.sector || '',
    row.metrica,
  ].join('|');
}

async function sembrarBenchmarks({ logger = console.log } = {}) {
  const { rows: actuales } = await query(
    `SELECT id, mercado, simbolo, industria, sector, metrica, valor, fuente, fecha_dato
     FROM valoracion_benchmarks WHERE vigente = true`
  );
  const existentes = new Map(actuales.map((row) => [benchmarkScopeKey(row), row]));
  let insertados = 0;
  let actualizados = 0;
  let sinCambios = 0;

  for (const scope of BENCHMARK_SEED) {
    const base = {
      mercado: scope.mercado || null,
      simbolo: scope.simbolo || null,
      industria: scope.industria || null,
      sector: scope.sector || null,
      fuente: scope.fuente || null,
      fecha_dato: scope.fecha_dato || null,
    };
    for (const metrica of METRICAS) {
      const valor = aNumero(scope.metricas?.[metrica]);
      if (valor === null) continue;
      const rowKey = benchmarkScopeKey({ ...base, metrica });
      const existing = existentes.get(rowKey);
      const sameValue = existing && Math.abs(Number(existing.valor) - valor) < 1e-9;
      const sameSource =
        existing && (existing.fuente || null) === (base.fuente || null);
      const sameDate =
        existing && fechaIso(existing.fecha_dato) === fechaIso(base.fecha_dato);
      if (sameValue && sameSource && sameDate) {
        sinCambios += 1;
        continue;
      }

      await withTransaction(async (client) => {
        if (existing) {
          await client.query(
            'UPDATE valoracion_benchmarks SET vigente = false, updated_at = now() WHERE id = $1',
            [existing.id]
          );
        }
        await client.query(
          `INSERT INTO valoracion_benchmarks
             (mercado, simbolo, industria, sector, metrica, valor, fuente, fecha_dato, vigente)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
          [
            base.mercado,
            base.simbolo,
            base.industria,
            base.sector,
            metrica,
            valor,
            base.fuente,
            base.fecha_dato,
          ]
        );
      });
      if (existing) actualizados += 1;
      else insertados += 1;
    }
  }

  logger(
    `Benchmarks: ${insertados} insertados, ${actualizados} actualizados, ${sinCambios} sin cambios`
  );
  return { insertados, actualizados, sinCambios };
}

async function asegurarBenchmarks() {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM valoracion_benchmarks WHERE vigente = true'
  );
  if ((rows[0]?.total || 0) === 0) {
    await sembrarBenchmarks({ logger: () => {} });
  }
}

async function obtenerBenchmarks({ mercado, simbolo, industria, sector }) {
  const { rows } = await query(
    `SELECT metrica, valor, simbolo, industria, sector, fuente, fecha_dato
     FROM valoracion_benchmarks
     WHERE vigente = true
       AND (mercado IS NULL OR mercado = $1)
       AND (
         (simbolo IS NOT NULL AND simbolo = $2)
         OR (simbolo IS NULL AND industria IS NOT NULL AND industria = $3)
         OR (simbolo IS NULL AND industria IS NULL AND sector IS NOT NULL AND sector = $4)
         OR (simbolo IS NULL AND industria IS NULL AND sector IS NULL)
       )`,
    [mercado, simbolo, industria || null, sector || null]
  );

  const mejores = new Map();
  for (const row of rows) {
    let prioridad = 1;
    if (row.simbolo && row.simbolo === simbolo) prioridad = 4;
    else if (row.industria && industria && row.industria === industria) prioridad = 3;
    else if (row.sector && sector && row.sector === sector) prioridad = 2;
    else if (!row.simbolo && !row.industria && !row.sector) prioridad = 1;
    else continue;

    const previo = mejores.get(row.metrica);
    if (!previo || prioridad > previo.prioridad) {
      mejores.set(row.metrica, {
        prioridad,
        valor: Number(row.valor),
        fuente: row.fuente,
        fecha_dato: fechaIso(row.fecha_dato),
      });
    }
  }

  const metricas = { ...DEFAULTS };
  const fuentes = {};
  for (const [metrica, entry] of mejores.entries()) {
    metricas[metrica] = entry.valor;
    fuentes[metrica] = { fuente: entry.fuente, fecha_dato: entry.fecha_dato };
  }
  return { metricas, fuentes };
}

function construirSupuestosBase(snapshot, benchmarks) {
  const datos = snapshot.datos || {};
  const ingresos = aNumero(datos.ingresos);
  const fcf = aNumero(datos.fcf);
  const ebitda = aNumero(datos.ebitda);
  const metricas = benchmarks.metricas;
  return {
    wacc: metricas.wacc,
    crecimiento: metricas.crecimiento,
    crecimiento_terminal: metricas.crecimiento_terminal,
    margen_fcf: ingresos > 0 && fcf !== null ? fcf / ingresos : null,
    margen_ebitda: ingresos > 0 && ebitda !== null ? ebitda / ingresos : null,
    multiplos: {
      pe: metricas.pe,
      ps: metricas.ps,
      pb: metricas.pb,
      ev_ebitda: metricas.ev_ebitda,
      ev_ebit: metricas.ev_ebit,
      ev_revenue: metricas.ev_revenue,
    },
    multiplos_salida: {
      ev_revenue: metricas.ev_revenue_salida,
      ev_ebitda: metricas.ev_ebitda_salida,
    },
  };
}

function aplicarOverrides(base, overrides) {
  const result = {
    ...base,
    multiplos: { ...base.multiplos },
    multiplos_salida: { ...base.multiplos_salida },
  };
  for (const key of CAMPOS_ESCALARES) {
    if (overrides && overrides[key] !== undefined) result[key] = overrides[key];
  }
  for (const key of CAMPOS_MULTIPLOS) {
    if (overrides?.multiplos?.[key] !== undefined) result.multiplos[key] = overrides.multiplos[key];
  }
  for (const key of CAMPOS_SALIDA) {
    if (overrides?.multiplos_salida?.[key] !== undefined) {
      result.multiplos_salida[key] = overrides.multiplos_salida[key];
    }
  }
  return result;
}

function mapValoracion(row) {
  return {
    id: row.id,
    usuario_id: row.usuario_id,
    mercado: row.mercado,
    simbolo: row.simbolo,
    snapshot_id: row.snapshot_id,
    fecha_corte: fechaIso(row.fecha_corte),
    periodo_fin: fechaIso(row.periodo_fin),
    precio: aNumero(row.precio),
    moneda: row.moneda,
    modelos: row.modelos || [],
    promedio: aNumero(row.promedio),
    minimo: aNumero(row.minimo),
    maximo: aNumero(row.maximo),
    mediana: aNumero(row.mediana),
    modelos_incluidos: Number(row.modelos_incluidos || 0),
    modelos_total: Number(row.modelos_total || 12),
    supuestos: row.supuestos,
    supuestos_hash: row.supuestos_hash,
    metodologia_version: row.metodologia_version,
    vigente: row.vigente,
    reemplaza_id: row.reemplaza_id,
    created_at: row.created_at,
  };
}

function mapAnalista(datos) {
  if (!datos) return null;
  const analista = {
    objetivo_medio: aNumero(datos.analista_objetivo_medio),
    objetivo_bajo: aNumero(datos.analista_objetivo_bajo),
    objetivo_alto: aNumero(datos.analista_objetivo_alto),
    objetivo_mediana: aNumero(datos.analista_objetivo_mediana),
    numero_analistas: aNumero(datos.analista_numero),
    recomendacion: datos.analista_recomendacion || null,
    recomendacion_media: aNumero(datos.analista_recomendacion_media),
    conteo: datos.analista_conteo || null,
  };
  const tieneDatos =
    analista.objetivo_medio !== null ||
    analista.objetivo_bajo !== null ||
    analista.objetivo_alto !== null ||
    analista.numero_analistas !== null;
  return tieneDatos ? analista : null;
}

function mapResumen(row, snapshotDatos = null) {
  const promedio = aNumero(row.promedio);
  return {
    simbolo: row.simbolo,
    mercado: row.mercado,
    fair_value: promedio,
    minimo: aNumero(row.minimo),
    maximo: aNumero(row.maximo),
    mediana: aNumero(row.mediana),
    moneda: row.moneda,
    modelos_incluidos: Number(row.modelos_incluidos || 0),
    modelos_total: Number(row.modelos_total || 12),
    fecha_corte: fechaIso(row.fecha_corte),
    periodo_fin: fechaIso(row.periodo_fin),
    actualizado_en: row.created_at,
    disponible: promedio !== null,
    es_override: row.usuario_id !== null,
    analista: mapAnalista(snapshotDatos),
  };
}

async function obtenerSnapshotVigente(mercado, simbolo) {
  const { rows } = await query(
    `SELECT * FROM fundamentales_snapshots
     WHERE mercado = $1 AND simbolo = $2 AND vigente = true
     ORDER BY created_at DESC LIMIT 1`,
    [mercado, simbolo]
  );
  return rows[0] || null;
}

async function obtenerValoracionVigente(mercado, simbolo, usuarioId = null) {
  const params = [mercado, simbolo];
  let filtroUsuario = 'usuario_id IS NULL';
  if (usuarioId) {
    params.push(usuarioId);
    filtroUsuario = `usuario_id = $${params.length}`;
  }
  const { rows } = await query(
    `SELECT * FROM valoraciones
     WHERE mercado = $1 AND simbolo = $2 AND vigente = true AND ${filtroUsuario}
     ORDER BY created_at DESC LIMIT 1`,
    params
  );
  return rows[0] || null;
}

async function obtenerOverrides(usuarioId, mercado, simbolo) {
  const { rows } = await query(
    `SELECT overrides FROM valoracion_supuestos
     WHERE usuario_id = $1 AND mercado = $2 AND simbolo = $3`,
    [usuarioId, mercado, simbolo]
  );
  return rows[0]?.overrides || null;
}

async function obtenerSimbolo(mercado, simbolo) {
  const { rows } = await query(
    `SELECT mercado, simbolo, nombre, moneda FROM mercado_simbolos
     WHERE mercado = $1 AND simbolo = $2`,
    [mercado, simbolo]
  );
  return rows[0] || null;
}

async function calcularYGuardarValoracion({
  mercado,
  simbolo,
  snapshot,
  usuarioId = null,
  overrides = null,
  forzar = false,
}) {
  if (SIN_VALORACION.has(String(simbolo || '').toUpperCase())) {
    const err = new Error('Valoracion no disponible para este simbolo');
    err.status = 400;
    throw err;
  }
  const benchmark = await obtenerBenchmarks({
    mercado,
    simbolo,
    industria: snapshot.datos?.industria || null,
    sector: snapshot.datos?.sector || null,
  });
  const base = construirSupuestosBase(snapshot, benchmark);
  const supuestos = aplicarOverrides(base, overrides || {});
  validarRangos(supuestos, { validarMargenes: false });
  const calculo = calcularModelos(snapshot.datos || {}, supuestos);
  const supuestosHash = hashJson({ metodologia_version: METODOLOGIA_VERSION, supuestos });
  const actual = await obtenerValoracionVigente(mercado, simbolo, usuarioId);

  if (
    !forzar &&
    actual &&
    actual.snapshot_id === snapshot.id &&
    actual.supuestos_hash === supuestosHash
  ) {
    return { ...mapValoracion(actual), sinCambios: true };
  }

  const row = await withTransaction(async (client) => {
    let reemplazaId = null;
    if (actual) {
      reemplazaId = actual.id;
      await client.query('UPDATE valoraciones SET vigente = false WHERE id = $1', [actual.id]);
    }
    const { rows } = await client.query(
      `INSERT INTO valoraciones (
         usuario_id, mercado, simbolo, snapshot_id, fecha_corte, periodo_fin,
         precio, moneda, modelos, promedio, minimo, maximo, mediana,
         modelos_incluidos, modelos_total, supuestos, supuestos_hash,
         metodologia_version, vigente, reemplaza_id
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9::jsonb, $10, $11, $12, $13,
         $14, $15, $16::jsonb, $17,
         $18, true, $19
       ) RETURNING *`,
      [
        usuarioId,
        mercado,
        simbolo,
        snapshot.id,
        snapshot.fecha_corte,
        snapshot.periodo_fin,
        aNumero(snapshot.datos?.precio),
        snapshot.moneda || snapshot.datos?.moneda || 'USD',
        JSON.stringify(calculo.modelos),
        calculo.promedio,
        calculo.minimo,
        calculo.maximo,
        calculo.mediana,
        calculo.modelos_incluidos,
        calculo.modelos_total,
        JSON.stringify(supuestos),
        supuestosHash,
        METODOLOGIA_VERSION,
        reemplazaId,
      ]
    );
    return rows[0];
  });

  return { ...mapValoracion(row), sinCambios: false };
}

async function recalcularValoraciones({
  mercado = 'nyse',
  simbolos = null,
  logger = console.log,
} = {}) {
  if (!MERCADOS.includes(mercado)) throw errorValidacion('Mercado invalido');
  await asegurarBenchmarks();

  const filtroSimbolos = Array.isArray(simbolos) && simbolos.length > 0
    ? simbolos.map((s) => String(s).toUpperCase())
    : null;
  const { rows: watchlist } = await query(
    `SELECT simbolo FROM mercado_simbolos
     WHERE mercado = $1 ${filtroSimbolos ? 'AND simbolo = ANY($2)' : ''}
     ORDER BY orden ASC, simbolo ASC`,
    filtroSimbolos ? [mercado, filtroSimbolos] : [mercado]
  );

  let calculadas = 0;
  let sinCambios = 0;
  const errores = [];

  for (const item of watchlist) {
    const simbolo = item.simbolo;
    if (SIN_VALORACION.has(String(simbolo).toUpperCase())) {
      await query(
        `UPDATE valoraciones SET vigente = false
         WHERE mercado = $1 AND simbolo = $2 AND vigente = true`,
        [mercado, simbolo]
      );
      continue;
    }
    const snapshot = await obtenerSnapshotVigente(mercado, simbolo);
    if (!snapshot) continue;
    try {
      const base = await calcularYGuardarValoracion({
        mercado,
        simbolo,
        snapshot,
        usuarioId: null,
      });
      if (base.sinCambios) sinCambios += 1;
      else calculadas += 1;

      const { rows: overridesRows } = await query(
        `SELECT usuario_id, overrides FROM valoracion_supuestos
         WHERE mercado = $1 AND simbolo = $2`,
        [mercado, simbolo]
      );
      for (const override of overridesRows) {
        const userResult = await calcularYGuardarValoracion({
          mercado,
          simbolo,
          snapshot,
          usuarioId: override.usuario_id,
          overrides: override.overrides || {},
        });
        if (userResult.sinCambios) sinCambios += 1;
        else calculadas += 1;
      }
    } catch (err) {
      errores.push({ simbolo, error: err.message });
      if (logger) logger(`Valoracion ${simbolo}: ${err.message}`);
    }
  }

  if (logger) {
    logger(
      `Valoraciones ${mercado}: ${calculadas} calculadas, ${sinCambios} sin cambios, ${errores.length} errores`
    );
  }
  await query(
    `INSERT INTO valoracion_sync_log (tipo, mercado, simbolos, insertados, actualizados, errores, detalle)
     VALUES ('valoraciones', $1, $2, $3, 0, $4::jsonb, $5::jsonb)`,
    [
      mercado,
      watchlist.length,
      calculadas,
      JSON.stringify(errores),
      JSON.stringify({ sin_cambios: sinCambios }),
    ]
  );
  return { mercado, simbolos: watchlist.length, calculadas, sinCambios, errores };
}

async function listarResumen({ mercado, usuarioId }) {
  if (!MERCADOS.includes(mercado)) throw errorValidacion('Mercado invalido (usa nyse o bvl)');
  const { rows: baseRows } = await query(
    `SELECT * FROM valoraciones
     WHERE mercado = $1 AND vigente = true AND usuario_id IS NULL`,
    [mercado]
  );
  const { rows: userRows } = await query(
    `SELECT * FROM valoraciones
     WHERE mercado = $1 AND vigente = true AND usuario_id = $2`,
    [mercado, usuarioId]
  );
  const { rows: snapshotRows } = await query(
    `SELECT DISTINCT ON (simbolo) simbolo, datos
     FROM fundamentales_snapshots
     WHERE mercado = $1 AND vigente = true
     ORDER BY simbolo, created_at DESC`,
    [mercado]
  );
  const snapshotsPorSimbolo = new Map(
    snapshotRows.map((item) => [item.simbolo, item.datos || null])
  );
  const mapa = new Map();
  for (const row of baseRows) mapa.set(row.simbolo, row);
  for (const row of userRows) mapa.set(row.simbolo, row);
  return {
    mercado,
    actualizado_en: new Date().toISOString(),
    simbolos: [...mapa.values()].map((row) =>
      mapResumen(row, snapshotsPorSimbolo.get(row.simbolo) || null)
    ),
  };
}

async function obtenerDetalle({ mercado, simbolo, usuarioId }) {
  if (!MERCADOS.includes(mercado)) throw errorValidacion('Mercado invalido (usa nyse o bvl)');
  const simboloNormalizado = String(simbolo || '').trim().toUpperCase();
  const info = await obtenerSimbolo(mercado, simboloNormalizado);
  if (!info) {
    const err = new Error('Simbolo no encontrado en el mercado');
    err.status = 404;
    throw err;
  }

  const base = await obtenerValoracionVigente(mercado, simboloNormalizado, null);
  const user = await obtenerValoracionVigente(mercado, simboloNormalizado, usuarioId);
  const row = user || base;
  const overrides = usuarioId ? await obtenerOverrides(usuarioId, mercado, simboloNormalizado) : null;

  const { rows: snapshotVigenteRows } = await query(
    `SELECT datos
     FROM fundamentales_snapshots
     WHERE mercado = $1 AND simbolo = $2 AND vigente = true
     ORDER BY created_at DESC LIMIT 1`,
    [mercado, simboloNormalizado]
  );
  const datosVigentes = snapshotVigenteRows[0]?.datos || null;

  if (!row) {
    return {
      disponible: false,
      mercado,
      simbolo: simboloNormalizado,
      nombre: info.nombre,
      moneda: info.moneda,
      motivo: 'Sin valoracion disponible para este simbolo',
      es_override: false,
      tiene_overrides: Boolean(overrides),
      overrides: overrides || {},
      analista: mapAnalista(datosVigentes),
      fundamentales: datosVigentes || {},
    };
  }

  const { rows: snapshotRows } = await query(
    `SELECT fuente, fuente_url, fuente_fecha, datos, fecha_corte, periodo_fin, tipo, created_at
     FROM fundamentales_snapshots WHERE id = $1`,
    [row.snapshot_id]
  );
  const snapshot = snapshotRows[0] || null;
  const valoracion = mapValoracion(row);
  const precio = valoracion.precio;
  const potencial =
    precio > 0 && valoracion.promedio !== null
      ? redondear((valoracion.promedio / precio - 1) * 100)
      : null;

  return {
    disponible: valoracion.promedio !== null,
    mercado,
    simbolo: simboloNormalizado,
    nombre: info.nombre,
    moneda: valoracion.moneda || info.moneda,
    ...valoracion,
    motivo:
      valoracion.promedio === null
        ? valoracion.modelos.find((item) => item.motivo)?.motivo ||
          'Sin valoracion disponible para este simbolo'
        : null,
    potencial_pct: potencial,
    es_override: row.usuario_id !== null,
    tiene_overrides: Boolean(overrides),
    overrides: overrides || {},
    analista: mapAnalista(datosVigentes || snapshot?.datos),
    fundamentales: snapshot?.datos || {},
    fuente: snapshot?.fuente || null,
    fuente_url: snapshot?.fuente_url || null,
    fuente_fecha: fechaIso(snapshot?.fuente_fecha),
    snapshot_creado_en: snapshot?.created_at || null,
    snapshot_tipo: snapshot?.tipo || null,
  };
}

async function guardarSupuestos({ mercado, simbolo, usuarioId, overrides }) {
  if (!MERCADOS.includes(mercado)) throw errorValidacion('Mercado invalido (usa nyse o bvl)');
  const simboloNormalizado = String(simbolo || '').trim().toUpperCase();
  const info = await obtenerSimbolo(mercado, simboloNormalizado);
  if (!info) {
    const err = new Error('Simbolo no encontrado en el mercado');
    err.status = 404;
    throw err;
  }
  if (SIN_VALORACION.has(simboloNormalizado)) {
    throw errorValidacion('Valoracion no disponible para este simbolo');
  }
  const limpios = normalizarOverrides(overrides);
  const snapshot = await obtenerSnapshotVigente(mercado, simboloNormalizado);
  if (!snapshot) throw errorValidacion('Sin fundamentales disponibles para este simbolo');

  const benchmark = await obtenerBenchmarks({
    mercado,
    simbolo: simboloNormalizado,
    industria: snapshot.datos?.industria || null,
    sector: snapshot.datos?.sector || null,
  });
  for (const key of ['margen_fcf', 'margen_ebitda']) {
    if (limpios[key] !== undefined && (limpios[key] < -5 || limpios[key] > 5)) {
      throw errorValidacion(
        `${key === 'margen_fcf' ? 'Margen FCF' : 'Margen EBITDA'} debe estar entre -500% y 500%`
      );
    }
  }
  const base = construirSupuestosBase(snapshot, benchmark);
  const efectivos = aplicarOverrides(base, limpios);
  validarRangos(efectivos, { validarMargenes: false });

  await query(
    `INSERT INTO valoracion_supuestos (usuario_id, mercado, simbolo, overrides, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, now())
     ON CONFLICT (usuario_id, mercado, simbolo)
     DO UPDATE SET overrides = EXCLUDED.overrides, updated_at = now()`,
    [usuarioId, mercado, simboloNormalizado, JSON.stringify(limpios)]
  );

  await calcularYGuardarValoracion({
    mercado,
    simbolo: simboloNormalizado,
    snapshot,
    usuarioId,
    overrides: limpios,
    forzar: true,
  });

  return obtenerDetalle({ mercado, simbolo: simboloNormalizado, usuarioId });
}

async function restaurarSupuestos({ mercado, simbolo, usuarioId }) {
  if (!MERCADOS.includes(mercado)) throw errorValidacion('Mercado invalido (usa nyse o bvl)');
  const simboloNormalizado = String(simbolo || '').trim().toUpperCase();
  const info = await obtenerSimbolo(mercado, simboloNormalizado);
  if (!info) {
    const err = new Error('Simbolo no encontrado en el mercado');
    err.status = 404;
    throw err;
  }
  await withTransaction(async (client) => {
    await client.query(
      'DELETE FROM valoracion_supuestos WHERE usuario_id = $1 AND mercado = $2 AND simbolo = $3',
      [usuarioId, mercado, simboloNormalizado]
    );
    await client.query(
      `UPDATE valoraciones SET vigente = false
       WHERE usuario_id = $1 AND mercado = $2 AND simbolo = $3 AND vigente = true`,
      [usuarioId, mercado, simboloNormalizado]
    );
  });
  return obtenerDetalle({ mercado, simbolo: simboloNormalizado, usuarioId });
}

module.exports = {
  MERCADOS,
  METODOLOGIA_VERSION,
  normalizarOverrides,
  validarRangos,
  sembrarBenchmarks,
  asegurarBenchmarks,
  obtenerBenchmarks,
  construirSupuestosBase,
  aplicarOverrides,
  calcularYGuardarValoracion,
  recalcularValoraciones,
  listarResumen,
  obtenerDetalle,
  guardarSupuestos,
  restaurarSupuestos,
  obtenerSnapshotVigente,
  obtenerValoracionVigente,
};
