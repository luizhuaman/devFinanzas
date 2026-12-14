import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardApi } from '../services/api';

const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

const money = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

function Kpi({ label, value, tone }) {
  return (
    <div className={`kpi ${tone || ''}`}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
    </div>
  );
}

export default function DashboardView() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    dashboardApi
      .summary()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <div className="card">Cargando panel…</div>;
  if (error) return <div className="card error">{error}</div>;
  if (!data) return null;

  const { kpis, distribucion } = data;

  const pieData = distribucion
    .filter((row) => Number(row.valor_actual) > 0)
    .map((row) => ({ name: row.simbolo, value: Number(row.valor_actual) }));

  const mercadoMap = {};
  distribucion.forEach((row) => {
    mercadoMap[row.mercado] = (mercadoMap[row.mercado] || 0) + Number(row.valor_actual);
  });
  const mercadoData = Object.entries(mercadoMap).map(([name, value]) => ({
    name: name === 'local' ? 'Local' : 'Extranjero',
    value,
  }));

  return (
    <div className="stack">
      <h1>Dashboard</h1>

      <div className="kpi-grid">
        <Kpi label="Valor actual" value={money(kpis.valor_actual)} />
        <Kpi label="Costo" value={money(kpis.costo)} />
        <Kpi label="P&L" value={money(kpis.pnl)} tone={kpis.pnl >= 0 ? 'up' : 'down'} />
        <Kpi
          label="Rentabilidad"
          value={`${Number(kpis.rentabilidad_pct || 0).toFixed(2)}%`}
          tone={kpis.rentabilidad_pct >= 0 ? 'up' : 'down'}
        />
      </div>

      <div className="chart-grid">
        <section className="card">
          <h2>Distribucion por activo</h2>
          {pieData.length === 0 ? (
            <p className="muted">Sin posiciones aun.</p>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="45%"
                    outerRadius="80%"
                    paddingAngle={2}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => money(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <h2>Local vs Extranjero</h2>
          {mercadoData.length === 0 ? (
            <p className="muted">Sin datos.</p>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mercadoData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={52} />
                  <Tooltip formatter={(value) => money(value)} />
                  <Bar dataKey="value" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Posiciones</h2>
        <div className="positions">
          {distribucion.length === 0 && <p className="muted">Sin posiciones aun.</p>}
          {distribucion.map((row) => (
            <div className="position-row" key={row.simbolo}>
              <div>
                <strong>{row.simbolo}</strong>
                <span className="muted"> · {row.mercado}</span>
              </div>
              <div className="right">
                <div>{money(row.valor_actual)}</div>
                <small className="muted">{Number(row.cantidad)} u.</small>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
