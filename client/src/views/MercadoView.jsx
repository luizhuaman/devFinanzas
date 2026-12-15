import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { mercadoApi } from '../services/api';

const REFRESH_MS = Number(import.meta.env.VITE_MARKET_REFRESH_MS) || 300000;

const MERCADOS = [
  { key: 'nyse', label: 'NYSE' },
  { key: 'bvl', label: 'BVL' },
];

function money(value, moneda) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: moneda || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return Number(value).toFixed(2);
  }
}

function number(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

function volume(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(
    Number(value)
  );
}

function timeLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('es-PE', { hour12: false });
}

export default function MercadoView() {
  const [mercado, setMercado] = useState(
    () => window.localStorage.getItem('df_mercado_tab') || 'nyse'
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [simbolo, setSimbolo] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');
  const requestRef = useRef(0);

  useEffect(() => {
    window.localStorage.setItem('df_mercado_tab', mercado);
  }, [mercado]);

  const load = useCallback(
    async (target, { silent = false } = {}) => {
      const reqId = requestRef.current + 1;
      requestRef.current = reqId;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const result = await mercadoApi.list(target);
        if (requestRef.current !== reqId) return;
        setData(result);
        setError('');
      } catch (err) {
        if (requestRef.current !== reqId) return;
        setError(err.message);
      } finally {
        if (requestRef.current === reqId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    setData(null);
    setError('');
    setAddError('');
    load(mercado);
  }, [mercado, load]);

  const marketOpen = data?.sesion?.abierto === true;

  useEffect(() => {
    if (!marketOpen) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(mercado, { silent: true });
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [marketOpen, mercado, load]);

  async function onAddSimbolo(event) {
    event.preventDefault();
    const value = simbolo.trim().toUpperCase();
    if (!value) return;
    setAddBusy(true);
    setAddError('');
    try {
      await mercadoApi.addSimbolo({ mercado, simbolo: value });
      setSimbolo('');
      await load(mercado, { silent: true });
    } catch (err) {
      setAddError(err.message);
    } finally {
      setAddBusy(false);
    }
  }

  const simbolos = data?.simbolos || [];

  return (
    <div className="stack market-view">
      <div className="market-head">
        <div>
          <h1>Mercado</h1>
          <p className="muted market-sub">
            {data?.fuente ? `Fuente: ${data.fuente}` : 'Cotizaciones en linea'}
            {data?.actualizado_en ? ` · Actualizado ${timeLabel(data.actualizado_en)}` : ''}
            {data?.stale ? ' · datos en cache' : ''}
          </p>
          {data?.sesion && (
            <p className="market-session">
              <span className={`market-status ${data.sesion.abierto ? 'open' : 'closed'}`}>
                {data.sesion.abierto ? 'Mercado abierto' : 'Mercado cerrado'}
              </span>
              <span className="muted">
                {data.sesion.abierto
                  ? `Auto-actualizacion cada 5 min · Horario ${data.sesion.horario} hora Peru`
                  : `Auto-actualizacion pausada · Horario ${data.sesion.horario} hora Peru (lun-vie)`}
              </span>
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn market-refresh"
          onClick={() => load(mercado, { silent: true })}
          disabled={loading || refreshing}
        >
          <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
          <span>Actualizar</span>
        </button>
      </div>

      <div className="market-tabs" role="tablist" aria-label="Mercados">
        {MERCADOS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={mercado === item.key}
            className={`market-tab ${mercado === item.key ? 'active' : ''}`}
            onClick={() => setMercado(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form className="market-add" onSubmit={onAddSimbolo}>
        <div className="market-add-field">
          <input
            value={simbolo}
            onChange={(event) => setSimbolo(event.target.value)}
            placeholder={`Agregar simbolo a ${mercado.toUpperCase()} (ej. ${mercado === 'bvl' ? 'CREDITC1' : 'AAPL'})`}
            aria-label="Agregar simbolo"
            maxLength={12}
          />
          <button className="btn primary" disabled={addBusy}>
            <Plus size={16} />
            <span>{addBusy ? 'Agregando…' : 'Agregar'}</span>
          </button>
        </div>
        {addError && <div className="error market-add-error">{addError}</div>}
      </form>

      {error && <div className="card error">{error}</div>}

      <section className="card market-card">
        {loading ? (
          <p className="muted">Cargando cotizaciones…</p>
        ) : simbolos.length === 0 ? (
          <p className="muted">No hay simbolos en este mercado.</p>
        ) : (
          <div className="market-table-wrap">
            <table className="market-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Simbolo</th>
                  <th className="num">Ultimo</th>
                  <th className="num">Apertura</th>
                  <th className="num">Maximo</th>
                  <th className="num">Minimo</th>
                  <th className="num">Cambio</th>
                  <th className="num">Cambio %</th>
                  <th className="num">Volumen</th>
                  <th className="num">Hora</th>
                </tr>
              </thead>
              <tbody>
                {simbolos.map((row) => {
                  const tone =
                    Number(row.cambio) > 0 ? 'up' : Number(row.cambio) < 0 ? 'down' : '';
                  return (
                    <tr key={row.simbolo}>
                      <td className="market-name">
                        <strong>{row.nombre}</strong>
                        <small className="muted">{row.moneda}</small>
                      </td>
                      <td className="market-symbol">{row.simbolo}</td>
                      <td className="num">{money(row.ultimo, row.moneda)}</td>
                      <td className="num">{number(row.apertura)}</td>
                      <td className="num">{number(row.maximo)}</td>
                      <td className="num">{number(row.minimo)}</td>
                      <td className={`num ${tone}`}>
                        {Number(row.cambio) > 0 ? '+' : ''}
                        {number(row.cambio)}
                      </td>
                      <td className={`num ${tone}`}>
                        {Number(row.cambio_pct) > 0 ? '+' : ''}
                        {number(row.cambio_pct)}%
                      </td>
                      <td className="num">{volume(row.volumen)}</td>
                      <td className="num">{timeLabel(row.hora)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
