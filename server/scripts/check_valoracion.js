const assert = require('node:assert/strict');
const { calcularModelos } = require('../services/valoracionModelos');

function cerca(actual, esperado, tolerancia = 0.05) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - esperado) <= tolerancia,
    `Se esperaba ${esperado} (±${tolerancia}) y se obtuvo ${actual}`
  );
}

function margen(valor, ingresos) {
  return valor / ingresos;
}

function fixtureMu() {
  const ingresos = 183.158e9;
  const ebitda = 155.852e9;
  const fcf = 90.98e9;
  const fundamentales = {
    ingresos,
    ebitda,
    ebit: 145.97e9,
    utilidad_neta: 126.94e9,
    eps: 110.85,
    fcf,
    caja_inversiones: 122.64e9,
    deuda_total: 4.74e9,
    patrimonio: 184.2e9,
    acciones: 1130655076,
    ingresos_por_accion: 161.99,
    valor_contable_por_accion: 162.29,
  };
  const supuestos = {
    wacc: 0.12,
    crecimiento: 0.146,
    crecimiento_terminal: 0.025,
    margen_fcf: margen(fcf, ingresos),
    margen_ebitda: margen(ebitda, ingresos),
    multiplos_salida: { ev_revenue: 5, ev_ebitda: 10 },
    multiplos: { pe: 15, ps: 5, pb: 5, ev_ebitda: 8, ev_ebit: 9, ev_revenue: 5 },
  };
  return { fundamentales, supuestos };
}

function fixtureNvda() {
  const ingresos = 302.969e9;
  const ebitda = 201.266e9;
  const fcf = 127.006e9;
  const acciones = 24.147e9;
  const patrimonio = 228.984e9;
  const utilidadNeta = 192.879e9;
  const fundamentales = {
    ingresos,
    ebitda,
    ebit: 197.579e9,
    utilidad_neta: utilidadNeta,
    eps: utilidadNeta / acciones,
    fcf,
    caja_inversiones: 22.443e9,
    deuda_total: 38.351e9,
    patrimonio,
    acciones,
    ingresos_por_accion: ingresos / acciones,
    valor_contable_por_accion: patrimonio / acciones,
  };
  const supuestos = {
    wacc: 0.12,
    crecimiento: 0.292,
    crecimiento_terminal: 0.025,
    margen_fcf: margen(fcf, ingresos),
    margen_ebitda: margen(ebitda, ingresos),
    multiplos_salida: { ev_revenue: 12, ev_ebitda: 18 },
    multiplos: { pe: 30, ps: 15, pb: 18, ev_ebitda: 24, ev_ebit: 25, ev_revenue: 15 },
  };
  return { fundamentales, supuestos };
}

function fixtureCrm() {
  const ingresos = 43.938e9;
  const ebitda = 12.862e9;
  const fcf = 15.154e9;
  const fundamentales = {
    ingresos,
    ebitda,
    ebit: 9.455e9,
    utilidad_neta: 9.662e9,
    eps: 11.74,
    fcf,
    caja_inversiones: 8.31e9,
    deuda_total: 41.743e9,
    patrimonio: 38.378e9,
    acciones: 823e6,
    ingresos_por_accion: 53.39,
    valor_contable_por_accion: 46.63,
  };
  const supuestos = {
    wacc: 0.085,
    crecimiento: 0.087,
    crecimiento_terminal: 0.025,
    margen_fcf: margen(fcf, ingresos),
    margen_ebitda: margen(ebitda, ingresos),
    multiplos_salida: { ev_revenue: 6, ev_ebitda: 20 },
    multiplos: { pe: 22.58, ps: 5.08, pb: 5.01, ev_ebitda: 21.59, ev_ebit: 28.78, ev_revenue: 5.89 },
  };
  return { fundamentales, supuestos };
}

function probarFixtures() {
  const muFixture = fixtureMu();
  const mu = calcularModelos(muFixture.fundamentales, muFixture.supuestos);
  cerca(mu.promedio, 1295.22, 0.15);
  cerca(mu.minimo, 809.96, 0.05);
  cerca(mu.maximo, 1858.81, 0.15);
  assert.equal(mu.modelos_incluidos, 12);

  const nvdaFixture = fixtureNvda();
  const nvda = calcularModelos(nvdaFixture.fundamentales, nvdaFixture.supuestos);
  cerca(nvda.promedio, 201.59, 0.05);
  cerca(nvda.minimo, 97.81, 0.05);
  cerca(nvda.maximo, 282.37, 0.05);
  assert.equal(nvda.modelos_incluidos, 12);

  const crmFixture = fixtureCrm();
  const crm = calcularModelos(crmFixture.fundamentales, crmFixture.supuestos);
  cerca(crm.promedio, 308.4, 0.1);
  cerca(crm.minimo, 233.62, 0.05);
  cerca(crm.maximo, 371.18, 0.05);
  assert.equal(crm.modelos_incluidos, 12);
}

function probarExclusiones() {
  const base = fixtureMu();
  const sinEps = calcularModelos(
    { ...base.fundamentales, eps: null },
    base.supuestos
  );
  const pe = sinEps.modelos.find((item) => item.clave === 'pe');
  assert.equal(pe.incluido, false);
  assert.equal(sinEps.modelos_incluidos, 11);
  assert.ok(sinEps.promedio > 0);

  const sinEbitda = calcularModelos(
    { ...base.fundamentales, ebitda: -1 },
    base.supuestos
  );
  for (const clave of ['ev_ebitda', 'dcf_5y_ebitda', 'dcf_10y_ebitda']) {
    assert.equal(sinEbitda.modelos.find((item) => item.clave === clave).incluido, false);
  }
  assert.equal(sinEbitda.modelos_incluidos, 9);

  const waccInvalido = calcularModelos(base.fundamentales, {
    ...base.supuestos,
    crecimiento_terminal: 0.15,
  });
  for (const clave of [
    'dcf_5y_revenue',
    'dcf_10y_revenue',
    'dcf_10y_growth',
    'dcf_5y_ebitda',
    'dcf_5y_growth',
    'dcf_10y_ebitda',
  ]) {
    assert.equal(waccInvalido.modelos.find((item) => item.clave === clave).incluido, false);
  }
  assert.equal(waccInvalido.modelos_incluidos, 6);

  const vacio = calcularModelos({}, {});
  assert.equal(vacio.modelos_incluidos, 0);
  assert.equal(vacio.promedio, null);
  assert.equal(vacio.minimo, null);
  assert.equal(vacio.maximo, null);

  const monedaDistinta = calcularModelos(
    { ...base.fundamentales, moneda: 'USD', moneda_financiera: 'TWD' },
    base.supuestos
  );
  assert.equal(monedaDistinta.modelos_incluidos, 0);
  assert.equal(monedaDistinta.promedio, null);
  assert.match(monedaDistinta.modelos[0].motivo, /Moneda financiera/);
}

function main() {
  probarFixtures();
  probarExclusiones();
  console.log('checks de valoracion OK');
  console.log('MU:', JSON.stringify({ promedio: 1295.22, rango: [809.96, 1858.81] }));
  console.log('NVDA:', JSON.stringify({ promedio: 201.59, rango: [97.81, 282.37] }));
  console.log('CRM:', JSON.stringify({ promedio: 308.4, rango: [233.62, 371.18] }));
}

main();
