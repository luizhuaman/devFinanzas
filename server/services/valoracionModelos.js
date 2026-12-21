const MODELOS = [
  { clave: 'pe', nombre: 'P/E Multiples', tipo: 'multiplo' },
  { clave: 'ps', nombre: 'Price / Sales Multiples', tipo: 'multiplo' },
  { clave: 'pb', nombre: 'Price / Book Multiples', tipo: 'multiplo' },
  { clave: 'ev_ebitda', nombre: 'EV / EBITDA Multiples', tipo: 'multiplo' },
  { clave: 'ev_ebit', nombre: 'EV / EBIT Multiples', tipo: 'multiplo' },
  { clave: 'ev_revenue', nombre: 'EV / Revenue Multiples', tipo: 'multiplo' },
  { clave: 'dcf_5y_revenue', nombre: '5Y DCF Revenue Exit', tipo: 'dcf' },
  { clave: 'dcf_10y_revenue', nombre: '10Y DCF Revenue Exit', tipo: 'dcf' },
  { clave: 'dcf_10y_growth', nombre: '10Y DCF Growth Exit', tipo: 'dcf' },
  { clave: 'dcf_5y_ebitda', nombre: '5Y DCF EBITDA Exit', tipo: 'dcf' },
  { clave: 'dcf_5y_growth', nombre: '5Y DCF Growth Exit', tipo: 'dcf' },
  { clave: 'dcf_10y_ebitda', nombre: '10Y DCF EBITDA Exit', tipo: 'dcf' },
];

function numero(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function redondear(value, decimales = 2) {
  if (!Number.isFinite(Number(value))) return null;
  return Number(Number(value).toFixed(decimales));
}

function mediana(valores) {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(ordenados.length / 2);
  if (ordenados.length % 2 === 1) return ordenados[medio];
  return (ordenados[medio - 1] + ordenados[medio]) / 2;
}

function construirModelo(clave, valor, motivo) {
  const meta = MODELOS.find((item) => item.clave === clave);
  const valido = motivo === null && Number.isFinite(valor);
  return {
    clave,
    nombre: meta?.nombre || clave,
    tipo: meta?.tipo || 'otro',
    valor: valido ? redondear(valor) : null,
    incluido: valido,
    motivo: valido ? null : motivo || 'Sin datos suficientes',
  };
}

function evaluarMultiplo(clave, multiplo, valorPorAccion) {
  const m = numero(multiplo);
  const v = numero(valorPorAccion);
  if (!(m > 0)) return construirModelo(clave, null, 'Sin múltiplo de referencia');
  if (!(v > 0)) return construirModelo(clave, null, 'Métrica por acción no positiva o sin datos');
  return construirModelo(clave, v * m, null);
}

function evaluarEv(clave, metrica, multiplo, cajaNeta, acciones) {
  const m = numero(multiplo);
  const v = numero(metrica);
  const cn = numero(cajaNeta);
  const sh = numero(acciones);
  if (!(m > 0)) return construirModelo(clave, null, 'Sin múltiplo de referencia');
  if (!(v > 0)) return construirModelo(clave, null, 'Métrica no positiva o sin datos');
  if (cn === null) return construirModelo(clave, null, 'Sin caja o deuda para calcular valor de empresa');
  if (!(sh > 0)) return construirModelo(clave, null, 'Sin acciones en circulación');
  const equity = v * m + cn;
  if (!(equity > 0)) return construirModelo(clave, null, 'Valor de capital no positivo');
  return construirModelo(clave, equity / sh, null);
}

function proyectarDcf({ horizonte, tipo, fundamentales, supuestos }) {
  const ingresos = numero(fundamentales.ingresos);
  const acciones = numero(fundamentales.acciones);
  const cajaNeta = numero(fundamentales.caja_inversiones) !== null && numero(fundamentales.deuda_total) !== null
    ? numero(fundamentales.caja_inversiones) - numero(fundamentales.deuda_total)
    : null;
  const fcf = numero(fundamentales.fcf);
  const ebitda = numero(fundamentales.ebitda);

  if (!(ingresos > 0)) return { valor: null, motivo: 'Sin ingresos TTM' };
  if (!(acciones > 0)) return { valor: null, motivo: 'Sin acciones en circulación' };
  if (cajaNeta === null) return { valor: null, motivo: 'Sin caja o deuda para calcular valor de empresa' };
  if (!(fcf > 0)) return { valor: null, motivo: 'FCF TTM no positivo o sin datos' };

  const margenFcf = numero(supuestos.margen_fcf);
  const margenEbitda = numero(supuestos.margen_ebitda);
  const wacc = numero(supuestos.wacc);
  const g0 = numero(supuestos.crecimiento);
  const gTerminal = numero(supuestos.crecimiento_terminal);
  const salida = supuestos.multiplos_salida || {};
  const salidaRevenue = numero(salida.ev_revenue);
  const salidaEbitda = numero(salida.ev_ebitda);

  if (!(margenFcf > 0)) return { valor: null, motivo: 'Margen FCF no positivo' };
  if (!(wacc > 0)) return { valor: null, motivo: 'Sin WACC válido' };
  if (g0 === null) return { valor: null, motivo: 'Sin crecimiento de ingresos' };
  if (gTerminal === null) return { valor: null, motivo: 'Sin crecimiento terminal' };
  if (!(wacc > gTerminal)) return { valor: null, motivo: 'WACC debe ser mayor al crecimiento terminal' };
  if (tipo === 'revenue' && !(salidaRevenue > 0)) return { valor: null, motivo: 'Sin múltiplo de salida EV/Revenue' };
  if (tipo === 'ebitda' && !(salidaEbitda > 0)) return { valor: null, motivo: 'Sin múltiplo de salida EV/EBITDA' };
  if (tipo === 'growth' && !(wacc > gTerminal)) return { valor: null, motivo: 'WACC debe ser mayor al crecimiento terminal' };
  if (tipo === 'ebitda' && !(margenEbitda > 0)) return { valor: null, motivo: 'Margen EBITDA no positivo' };
  if (tipo === 'ebitda' && !(ebitda > 0)) return { valor: null, motivo: 'EBITDA TTM no positivo o sin datos' };

  let ingresosProyectados = ingresos;
  let valorPresente = 0;
  let fcfUltimo = 0;

  for (let anio = 1; anio <= horizonte; anio += 1) {
    const paso = horizonte > 1 ? (anio - 1) / (horizonte - 1) : 1;
    const crecimiento = g0 - (g0 - gTerminal) * paso;
    ingresosProyectados *= 1 + crecimiento;
    const fcfAnio = ingresosProyectados * margenFcf;
    valorPresente += fcfAnio / (1 + wacc) ** anio;
    fcfUltimo = fcfAnio;
  }

  let valorTerminal;
  if (tipo === 'revenue') {
    valorTerminal = ingresosProyectados * salidaRevenue;
  } else if (tipo === 'ebitda') {
    const ebitdaUltimo = ingresosProyectados * margenEbitda;
    valorTerminal = ebitdaUltimo * salidaEbitda;
  } else {
    valorTerminal = (fcfUltimo * (1 + gTerminal)) / (wacc - gTerminal);
  }

  const valorEmpresa = valorPresente + valorTerminal / (1 + wacc) ** horizonte;
  const valorCapital = valorEmpresa + cajaNeta;
  if (!(valorCapital > 0)) return { valor: null, motivo: 'Valor de capital no positivo' };

  return { valor: valorCapital / acciones, motivo: null };
}

function modelosNoDisponibles(motivo) {
  return MODELOS.map((item) => ({
    clave: item.clave,
    nombre: item.nombre,
    tipo: item.tipo,
    valor: null,
    incluido: false,
    motivo,
  }));
}

function calcularModelos(fundamentales, supuestos) {
  const f = fundamentales || {};
  const s = supuestos || {};
  const moneda = String(f.moneda || '').toUpperCase();
  const monedaFinanciera = String(f.moneda_financiera || moneda).toUpperCase();
  if (moneda && monedaFinanciera && moneda !== monedaFinanciera) {
    return {
      modelos: modelosNoDisponibles('Moneda financiera distinta a la moneda de cotizacion'),
      promedio: null,
      minimo: null,
      maximo: null,
      mediana: null,
      modelos_incluidos: 0,
      modelos_total: MODELOS.length,
    };
  }

  const multiplos = s.multiplos || {};
  const acciones = numero(f.acciones);
  const cajaNeta = numero(f.caja_inversiones) !== null && numero(f.deuda_total) !== null
    ? numero(f.caja_inversiones) - numero(f.deuda_total)
    : null;

  const modelos = [
    evaluarMultiplo('pe', multiplos.pe, f.eps),
    evaluarMultiplo('ps', multiplos.ps, f.ingresos_por_accion),
    evaluarMultiplo('pb', multiplos.pb, f.valor_contable_por_accion),
    evaluarEv('ev_ebitda', f.ebitda, multiplos.ev_ebitda, cajaNeta, acciones),
    evaluarEv('ev_ebit', f.ebit, multiplos.ev_ebit, cajaNeta, acciones),
    evaluarEv('ev_revenue', f.ingresos, multiplos.ev_revenue, cajaNeta, acciones),
  ];

  const dcfDefs = [
    ['dcf_5y_revenue', 5, 'revenue'],
    ['dcf_10y_revenue', 10, 'revenue'],
    ['dcf_10y_growth', 10, 'growth'],
    ['dcf_5y_ebitda', 5, 'ebitda'],
    ['dcf_5y_growth', 5, 'growth'],
    ['dcf_10y_ebitda', 10, 'ebitda'],
  ];

  for (const [clave, horizonte, tipo] of dcfDefs) {
    const result = proyectarDcf({ horizonte, tipo, fundamentales: f, supuestos: s });
    modelos.push(construirModelo(clave, result.valor, result.motivo));
  }

  const incluidos = modelos.filter((item) => item.incluido && Number.isFinite(item.valor));
  const valores = incluidos.map((item) => item.valor);
  const promedio = valores.length > 0 ? redondear(valores.reduce((a, b) => a + b, 0) / valores.length) : null;
  const minimo = valores.length > 0 ? redondear(Math.min(...valores)) : null;
  const maximo = valores.length > 0 ? redondear(Math.max(...valores)) : null;
  const medianaValor = valores.length > 0 ? redondear(mediana(valores)) : null;

  return {
    modelos,
    promedio,
    minimo,
    maximo,
    mediana: medianaValor,
    modelos_incluidos: valores.length,
    modelos_total: MODELOS.length,
  };
}

module.exports = {
  MODELOS,
  MODELOS_POR_CLAVE: Object.fromEntries(MODELOS.map((item) => [item.clave, item])),
  calcularModelos,
  numero,
  redondear,
};
