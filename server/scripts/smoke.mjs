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

  const me = await fetch(`${base}/api/auth/me`, { headers: auth });
  console.log('me', me.status, (await me.json()).user?.email);
}

main().catch((err) => {
  console.error('SMOKE FAILED', err);
  process.exit(1);
});
