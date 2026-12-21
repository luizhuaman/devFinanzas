import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Info } from 'lucide-react';
import { dashboardApi } from '../services/api';
import Modal from '../components/Modal.jsx';
import SortableTh from '../components/SortableTh.jsx';
import { money } from '../utils/format.js';
import { sortRows, toggleSort } from '../utils/sort.js';

const PERIODOS = [
  { key: 'semana', label: 'Semana' },
  { key: 'mes', label: 'Mes' },
  { key: 'ano', label: 'Año' },
  { key: 'total', label: 'Total' },
];

const MONEDAS = ['PEN', 'USD'];

function fechaCorta(value) {
  if (!value) return '';
  const [y, m, d] = String(value).slice(0, 10).split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}`;
}

function fechaLarga() {
  return new Date().toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function pct(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

const BROKER_COLUMNS = [
  { key: 'moneda', label: 'Moneda', type: 'string' },
  { key: 'valor_actual', label: 'Valor actual', type: 'number', num: true },
  { key: 'efectivo', label: 'Efectivo', type: 'number', num: true },
  { key: 'costo', label: 'Invertido', type: 'number', num: true },
  { key: 'ganancia', label: 'Ganancia', type: 'number', num: true },
  { key: 'rentabilidad_pct', label: 'Rend.', type: 'number', num: true },
];

function BrokerMonedasTable({ monedas }) {
  const [sort, setSort] = useState(null);
  const rows = sortRows(monedas, sort, BROKER_COLUMNS);

  function onSort(key) {
    setSort((prev) => toggleSort(prev, key));
  }

  return (
    <div className="market-table-wrap">
      <table className="market-table broker-table">
        <thead>
          <tr>
            {BROKER_COLUMNS.map((column) => (
              <SortableTh
                key={column.key}
                label={column.label}
                sortKey={column.key}
                sort={sort}
                onSort={onSort}
                className={column.num ? 'num' : ''}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.moneda}>
              <td>
                <strong>{m.moneda}</strong>
              </td>
              <td className="num">{money(m.valor_actual, m.moneda)}</td>
              <td className="num">{money(m.efectivo, m.moneda)}</td>
              <td className="num">{money(m.costo, m.moneda)}</td>
              <td className={`num ${Number(m.ganancia) >= 0 ? 'up' : 'down'}`}>
                {money(m.ganancia, m.moneda)}
              </td>
              <td className={`num ${Number(m.rentabilidad_pct) >= 0 ? 'up' : 'down'}`}>
                {pct(m.rentabilidad_pct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [periodo, setPeriodo] = useState('mes');
  const [moneda, setMoneda] = useState('USD');
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    dashboardApi
      .summary({ periodo, moneda })
      .then((result) => {
        if (alive) {
          setData(result);
          setError('');
        }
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
  }, [periodo, moneda]);

  if (loading && !data) return <div className="card">Cargando panel…</div>;
  if (error && !data) return <div className="card error">{error}</div>;
  if (!data) return null;

  const historial = data.historial || [];
  const resumen = data.resumen_periodo || {};
  const porMoneda = data.por_moneda || [];
  const porBroker = data.por_broker || [];
  const ganancia = Number(resumen.ganancia_aprox || 0);
  const twr = Number(resumen.twr_pct || 0);
  const tone = ganancia >= 0 ? 'up' : 'down';
  const twrTone = twr >= 0 ? 'up' : 'down';

  return (
    <div className="stack dashboard-view">
      <div className="market-head">
        <div>
          <h1>Rendimiento</h1>
          <p className="muted market-sub">
            Rendimiento de tu capital por moneda y broker · TWR
          </p>
        </div>
        <div className="currency-toggle" role="group" aria-label="Moneda">
          {MONEDAS.map((cur) => (
            <button
              key={cur}
              type="button"
              className={moneda === cur ? 'active' : ''}
              onClick={() => setMoneda(cur)}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="card error">{error}</div>}

      <section className="card perf-hero">
        <div className="perf-hero-top">
          <div>
            <span className="kpi-label">Valor actual</span>
            <div className="perf-big">{money(resumen.valor_actual, moneda)}</div>
          </div>
          <span className={`perf-gain ${tone}`}>
            {ganancia >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
            {money(Math.abs(ganancia), moneda)} ({pct(resumen.rendimiento_pct)})
          </span>
        </div>

        <div className="perf-metrics">
          <div>
            <span className="kpi-label">Inversión al cierre</span>
            <strong>{money(resumen.inversion, moneda)}</strong>
          </div>
          <div>
            <span className="kpi-label">Ganancia aprox.</span>
            <strong className={tone}>{money(ganancia, moneda)}</strong>
          </div>
          <div>
            <span className="kpi-label">Fecha</span>
            <strong>{fechaLarga()}</strong>
          </div>
        </div>

        <div className="perf-chart">
          {historial.length === 0 ? (
            <p className="muted">Sin historial para este periodo.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historial} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.25)" />
                <XAxis
                  dataKey="fecha"
                  tickFormatter={fechaCorta}
                  tick={{ fontSize: 11 }}
                  minTickGap={28}
                  stroke="var(--muted)"
                />
                <YAxis tick={{ fontSize: 11 }} width={64} stroke="var(--muted)" />
                <Tooltip
                  formatter={(value) => money(value, moneda)}
                  labelFormatter={(label) => String(label)}
                />
                <Line
                  type="monotone"
                  dataKey="valor"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <p className="muted perf-note">
          El valor de tus inversiones se calcula utilizando los precios de cierre disponibles e incluye
          depositos, retiros y dividendos.
        </p>

        <div className="segmented perf-periods">
          {PERIODOS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={periodo === item.key ? 'seg active' : 'seg'}
              onClick={() => setPeriodo(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="card perf-twr-card">
        <div className="perf-twr-head">
          <div>
            <span className="kpi-label">Rendimiento</span>
            <div className={`perf-twr ${twrTone}`}>
              {twr >= 0 ? <ArrowUpRight size={20} /> : <ArrowDownRight size={20} />}
              {pct(twr)}
            </div>
            <p className="muted perf-note">
              Calculado en el tiempo (TWR) · {moneda}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setInfoOpen(true)}
            title="¿Cómo calculamos tu rendimiento?"
            aria-label="¿Cómo calculamos tu rendimiento?"
          >
            <Info size={18} />
          </button>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Resumen por moneda</h2>
        </div>
        <div className="perf-currency-grid">
          {porMoneda.map((item) => {
            const toneCur = Number(item.ganancia) >= 0 ? 'up' : 'down';
            return (
              <button
                key={item.moneda}
                type="button"
                className={`card perf-currency ${item.moneda === moneda ? 'active' : ''}`}
                onClick={() => setMoneda(item.moneda)}
              >
                <div className="perf-currency-head">
                  <strong>{item.moneda}</strong>
                  <span className={`perf-gain ${toneCur}`}>{pct(item.rentabilidad_pct)}</span>
                </div>
                <div className="perf-currency-row">
                  <span className="muted">Valor actual</span>
                  <strong>{money(item.valor_actual, item.moneda)}</strong>
                </div>
                <div className="perf-currency-row">
                  <span className="muted">Efectivo</span>
                  <span>{money(item.efectivo, item.moneda)}</span>
                </div>
                <div className="perf-currency-row">
                  <span className="muted">Invertido</span>
                  <span>{money(item.costo, item.moneda)}</span>
                </div>
                <div className="perf-currency-row">
                  <span className="muted">Ganancia</span>
                  <strong className={toneCur}>{money(item.ganancia, item.moneda)}</strong>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Rendimiento por broker</h2>
        </div>
        {porBroker.length === 0 ? (
          <div className="card">
            <p className="muted">Aun no tienes portafolios registrados.</p>
          </div>
        ) : (
          <div className="broker-perf-list">
            {porBroker.map((broker) => (
              <div className="card broker-perf" key={broker.broker_id || 'sin-broker'}>
                <div className="broker-perf-head">
                  <div>
                    <h3>{broker.broker_nombre}</h3>
                    <p className="muted broker-perf-sub">
                      {broker.portafolios.map((pf) => pf.nombre).join(' · ')}
                    </p>
                  </div>
                  <span className="muted">
                    {broker.portafolios.length}{' '}
                    {broker.portafolios.length === 1 ? 'portafolio' : 'portafolios'}
                  </span>
                </div>
                {broker.monedas.length === 0 ? (
                  <p className="muted">Sin inversiones ni efectivo aun.</p>
                ) : (
                  <BrokerMonedasTable monedas={broker.monedas} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {infoOpen && (
        <Modal title="¿Cómo calculamos tu rendimiento?" onClose={() => setInfoOpen(false)}>
          <div className="twr-info">
            <p>
              El rendimiento muestra cuánto han aumentado o disminuido tus inversiones, en porcentaje,
              durante el periodo seleccionado.
            </p>
            <p>
              Se calcula utilizando la metodología de rentabilidad ponderada por tiempo (TWR), que
              permite medir el desempeño de tus inversiones sin que los depósitos o retiros de dinero
              afecten el resultado.
            </p>
            <p>
              Así puedes conocer cómo se ha comportado tu portafolio, independientemente de cuánto
              dinero hayas depositado o retirado.
            </p>
            <p>
              Ten en cuenta que este porcentaje no representa directamente la cantidad de dinero que
              has ganado o perdido.
            </p>
            <button type="button" className="btn primary twr-ok" onClick={() => setInfoOpen(false)}>
              Entendido
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
