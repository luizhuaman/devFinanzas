const base = 'http://127.0.0.1:5001';

async function main() {
  const health = await fetch(`${base}/api/health`);
  console.log('health', health.status, await health.text());

  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@finanzas.local', password: 'demo1234' }),
  });
  const lj = await login.json();
  console.log('login', login.status, lj.user?.email, 'token?', Boolean(lj.accessToken));
  if (!lj.accessToken) throw new Error('no access token');

  const auth = { Authorization: `Bearer ${lj.accessToken}` };

  const dash = await fetch(`${base}/api/dashboard`, { headers: auth });
  const dj = await dash.json();
  console.log('dashboard', dash.status, JSON.stringify(dj.kpis));
  console.log(
    'posiciones',
    (dj.distribucion || []).map((d) => `${d.simbolo}:${Math.round(d.valor_actual)}`).join(', ')
  );

  const pf = await fetch(`${base}/api/portafolios`, { headers: auth });
  const pj = await pf.json();
  console.log('portafolios', pf.status, (pj.portafolios || []).map((p) => p.nombre).join(', '));

  if (pj.portafolios?.[0]) {
    const det = await fetch(`${base}/api/portafolios/${pj.portafolios[0].id}`, { headers: auth });
    const dj2 = await det.json();
    console.log(
      'detalle portafolio',
      det.status,
      'efectivo:',
      JSON.stringify(dj2.saldos),
      'posiciones:',
      (dj2.posiciones || []).length,
      'movimientos:',
      (dj2.movimientos || []).length,
      'dividendos:',
      (dj2.dividendos || []).length
    );
  }

  const activosRes = await fetch(`${base}/api/activos`, { headers: auth });
  const activosJson = await activosRes.json();
  console.log('activos', activosRes.status, (activosJson.activos || []).length);

  const plantillasRes = await fetch(`${base}/api/plantillas`, { headers: auth });
  const plantillasJson = await plantillasRes.json();
  console.log(
    'plantillas',
    plantillasRes.status,
    'brokers:',
    (plantillasJson.brokers || []).length
  );

  const news = await fetch(`${base}/api/noticias`, { headers: auth });
  const nj = await news.json();
  console.log(
    'noticias',
    news.status,
    'total:',
    nj.total,
    'primeras:',
    (nj.noticias || []).slice(0, 2).map((n) => n.simbolo || n.categoria).join(', ')
  );

  const newsMine = await fetch(`${base}/api/noticias?misActivos=true`, { headers: auth });
  const nmj = await newsMine.json();
  console.log(
    'noticias misActivos',
    newsMine.status,
    'total:',
    nmj.total,
    'simbolos:',
    [...new Set((nmj.noticias || []).map((n) => n.simbolo))].join(', ')
  );

  for (const mercado of ['nyse', 'bvl']) {
    const mk = await fetch(`${base}/api/mercado?mercado=${mercado}`, { headers: auth });
    const mj = await mk.json();
    const first = (mj.simbolos || [])[0];
    console.log(
      'mercado',
      mercado,
      mk.status,
      'fuente:',
      mj.fuente,
      'simbolos:',
      (mj.simbolos || []).length,
      first ? `${first.simbolo}=${first.ultimo} ${first.moneda}` : mj.error || ''
    );
    if (mercado === 'nyse' && first?.simbolo_id) {
      const addFav = await fetch(`${base}/api/mercado/favoritos`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ simbolo_id: first.simbolo_id }),
      });
      const mk2 = await fetch(`${base}/api/mercado?mercado=nyse`, { headers: auth });
      const mj2 = await mk2.json();
      const marcado = (mj2.simbolos || []).find((s) => s.simbolo === first.simbolo);
      const delFav = await fetch(`${base}/api/mercado/favoritos/${first.simbolo_id}`, {
        method: 'DELETE',
        headers: auth,
      });
      const mk3 = await fetch(`${base}/api/mercado?mercado=nyse`, { headers: auth });
      const mj3 = await mk3.json();
      const desmarcado = (mj3.simbolos || []).find((s) => s.simbolo === first.simbolo);
      console.log(
        'favoritos',
        addFav.status,
        'marcado:',
        marcado?.favorito,
        'delete:',
        delFav.status,
        'desmarcado:',
        desmarcado?.favorito
      );
    }
  }

  const valoracion = await fetch(`${base}/api/valoracion?mercado=nyse`, { headers: auth });
  const valoracionJson = await valoracion.json();
  const conFairValue = (valoracionJson.simbolos || []).filter((item) => item.fair_value !== null);
  console.log(
    'valoracion',
    valoracion.status,
    'simbolos:',
    (valoracionJson.simbolos || []).length,
    'con fair value:',
    conFairValue.length
  );
  if (conFairValue[0]) {
    const detalle = await fetch(
      `${base}/api/valoracion/nyse/${encodeURIComponent(conFairValue[0].simbolo)}`,
      { headers: auth }
    );
    const detalleJson = await detalle.json();
    console.log(
      'detalle valoracion',
      detalle.status,
      detalleJson.simbolo,
      'fair:',
      detalleJson.promedio,
      'modelos:',
      (detalleJson.modelos || []).length,
      'incluidos:',
      detalleJson.modelos_incluidos
    );
  }

  const me = await fetch(`${base}/api/auth/me`, { headers: auth });
  console.log('me', me.status, (await me.json()).user?.email);
}

main().catch((err) => {
  console.error('SMOKE FAILED', err);
  process.exit(1);
});
