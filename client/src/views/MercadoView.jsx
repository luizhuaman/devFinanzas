import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, Star } from 'lucide-react';
import { mercadoApi, valoracionApi } from '../services/api';
import SortableTh from '../components/SortableTh.jsx';
import FairValueCell from '../components/FairValueCell.jsx';
import ValoracionDetalleModal from '../components/ValoracionDetalleModal.jsx';
import { sortRows, toggleSort } from '../utils/sort.js';
import { recomendacionLabel } from '../utils/analistas.js';
import { useAuth } from '../context/AuthContext.jsx';

const REFRESH_MS = Number(import.meta.env.VITE_MARKET_REFRESH_MS) || 300000;

const MERCADOS = [
  { key: 'nyse', label: 'NYSE' },
  { key: 'bvl', label: 'BVL' },
];

function upsideDe(row) {
  const fair = Number(row.valoracion?.fair_value);
  const price = Number(row.ultimo);
  if (
    row.valoracion?.fair_value === null ||
    row.valoracion?.fair_value === undefined ||
    !Number.isFinite(fair) ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    return null;
  }
  return (fair / price - 1) * 100;
}

const COLUMNS = [
  {
    key: 'nombre',
    label: 'Nombre',
    type: 'string',
    accessor: (row) => row.simbolo || row.nombre || '',
  },
  { key: 'ultimo', label: 'Ultimo', type: 'number', num: true },
  { key: 'apertura', label: 'Apertura', type: 'number', num: true },
  { key: 'maximo', label: 'Maximo', type: 'number', num: true },
  { key: 'minimo', label: 'Minimo', type: 'number', num: true },
  {
    key: 'cambio',
    label: 'Cambio',
    type: 'number',
    num: true,
    hint: 'Variacion respecto al precio de apertura',
  },
  {
    key: 'cambio_pct',
    label: 'Cambio %',
    type: 'number',
    num: true,
    hint: 'Variacion porcentual respecto al precio de apertura',
  },
  { key: 'volumen', label: 'Volumen', type: 'number', num: true },
  {
    key: 'rango_52s',
    label: 'Rango 52 sem.',
    type: 'number',
    num: true,
    hint: 'Precio minimo y maximo de las ultimas 52 semanas',
    accessor: (row) => {
      const min = Number(row.minimo_52s);
      const max = Number(row.maximo_52s);
      const price = Number(row.ultimo);
      if (
        row.minimo_52s === null ||
        row.maximo_52s === null ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        !Number.isFinite(price) ||
        max <= min
      ) {
        return null;
      }
      return ((price - min) / (max - min)) * 100;
    },
  },
  {
    key: 'eps_ttm',
    label: 'EPS (TTM)',
    type: 'number',
    num: true,
    hint: 'Ganancia por accion de los ultimos 12 meses',
  },
  {
    key: 'market_cap',
    label: 'Capitalizacion bursatil',
    type: 'number',
    num: true,
    hint: 'Precio actual x acciones en circulacion',
  },
  {
    key: 'fair_value',
    label: 'Fair value',
    type: 'number',
    num: true,
    accessor: (row) => row.valoracion?.fair_value ?? null,
  },
  {
    key: 'objetivo_analistas',
    label: 'Objetivo analistas',
    type: 'number',
    num: true,
    hint: 'Precio objetivo promedio de analistas (Yahoo Finance)',
    accessor: (row) => row.valoracion?.analista?.objetivo_medio ?? null,
  },
  { key: 'upside', label: 'Upside', type: 'number', num: true, accessor: (row) => upsideDe(row) },
];

const PESOS_COLUMNA = {
  nombre: 16,
  ultimo: 8,
  apertura: 8,
  maximo: 8,
  minimo: 8,
  cambio: 8,
  cambio_pct: 9,
  volumen: 9,
  rango_52s: 12,
  eps_ttm: 10,
  market_cap: 14,
  fair_value: 15,
  objetivo_analistas: 12,
  upside: 9,
};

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

function compactMoney(value, moneda) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const formatted = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(Number(value));
  return `${moneda || 'USD'} ${formatted}`;
}

function dateTimeLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const time = date.toLocaleTimeString('es-PE', { hour12: false });
  return `${day}/${month}/${year} ${time}`;
}

export default function MercadoView() {
  const { user } = useAuth();
  const [mercado, setMercado] = useState(
    () => window.localStorage.getItem('df_mercado_tab') || 'nyse'
  );
  const [data, setData] = useState(null);
  const [valoraciones, setValoraciones] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [simbolo, setSimbolo] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');
  const [sort, setSort] = useState(null);
  const [soloFavoritos, setSoloFavoritos] = useState(
    () => window.localStorage.getItem('df_mercado_fav') === '1'
  );
  const [favBusy, setFavBusy] = useState({});
  const requestRef = useRef(0);
  const userIdRef = useRef(user?.id || null);

  useEffect(() => {
    window.localStorage.setItem('df_mercado_tab', mercado);
  }, [mercado]);

  useEffect(() => {
    window.localStorage.setItem('df_mercado_fav', soloFavoritos ? '1' : '0');
  }, [soloFavoritos]);

  useEffect(() => {
    const nextUserId = user?.id || null;
    if (userIdRef.current !== nextUserId) {
      userIdRef.current = nextUserId;
      setSoloFavoritos(false);
      window.localStorage.removeItem('df_mercado_fav');
    }
  }, [user?.id]);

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
        const [result, valoracionResult] = await Promise.all([
          mercadoApi.list(target),
          target === 'nyse' ? valoracionApi.resumen(target).catch(() => null) : Promise.resolve(null),
        ]);
        if (requestRef.current !== reqId) return;
        setData(result);
        setValoraciones(valoracionResult?.simbolos || []);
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
    setValoraciones([]);
    setDetalle(null);
    setSort(null);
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

  async function onToggleFavorito(row) {
    if (!row.simbolo_id || favBusy[row.simbolo]) return;
    setFavBusy((prev) => ({ ...prev, [row.simbolo]: true }));
    setError('');
    try {
      if (row.favorito) {
        await mercadoApi.removeFavorito(row.simbolo_id);
      } else {
        await mercadoApi.addFavorito(row.simbolo_id);
      }
      setData((prev) => ({
        ...prev,
        simbolos: (prev?.simbolos || []).map((item) =>
          item.simbolo === row.simbolo ? { ...item, favorito: !row.favorito } : item
        ),
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setFavBusy((prev) => {
        const next = { ...prev };
        delete next[row.simbolo];
        return next;
      });
    }
  }

  const mostrarValoracion = mercado === 'nyse';
  const esBvl = mercado === 'bvl';
  const columnas = COLUMNS.filter((column) => {
    if (
      column.key === 'fair_value' ||
      column.key === 'objetivo_analistas' ||
      column.key === 'upside'
    ) {
      return mostrarValoracion;
    }
    if (column.key === 'eps_ttm' || column.key === 'market_cap') return esBvl;
    return true;
  });
  const mostrarRango52 = columnas.some((column) => column.key === 'rango_52s');
  const totalPeso = columnas.reduce(
    (total, column) => total + (PESOS_COLUMNA[column.key] || 8),
    0
  );
  const valoracionesPorSimbolo = new Map(
    (valoraciones || []).map((item) => [item.simbolo, item])
  );
  const favoritosCount = (data?.simbolos || []).filter((row) => row.favorito).length;
  const simbolos = sortRows(
    (data?.simbolos || [])
      .filter((row) => !soloFavoritos || row.favorito)
      .map((row) => ({
        ...row,
        valoracion: valoracionesPorSimbolo.get(row.simbolo) || null,
      })),
    sort,
    columnas
  );

  function onSort(key) {
    setSort((prev) => toggleSort(prev, key));
  }

  return (
    <div className="stack market-view">
      <div className="market-head">
        <div>
          <h1>Mercado</h1>
          <p className="muted market-sub">
            {data?.fuente ? `Fuente: ${data.fuente}` : 'Cotizaciones en linea'}
            {data?.actualizado_en ? ` · Actualizado ${dateTimeLabel(data.actualizado_en)}` : ''}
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
          <button
            type="button"
            className={`fav-toggle ${soloFavoritos ? 'active' : ''}`}
            aria-pressed={soloFavoritos}
            title={soloFavoritos ? 'Ver todos los simbolos' : 'Ver solo favoritos'}
            aria-label={soloFavoritos ? 'Ver todos los simbolos' : 'Ver solo favoritos'}
            onClick={() => setSoloFavoritos((value) => !value)}
          >
            <Star size={18} fill={soloFavoritos ? 'currentColor' : 'none'} />
            {favoritosCount > 0 && <span className="fav-count">{favoritosCount}</span>}
          </button>
        </div>
        {addError && <div className="error market-add-error">{addError}</div>}
      </form>

      {error && <div className="card error">{error}</div>}

      <section className="card market-card">
        {loading ? (
          <p className="muted">Cargando cotizaciones…</p>
        ) : simbolos.length === 0 ? (
          <p className="muted">
            {soloFavoritos
              ? `No tienes favoritos en ${mercado.toUpperCase()}. Marca la estrella en un simbolo.`
              : 'No hay simbolos en este mercado.'}
          </p>
        ) : (
          <div className="market-table-wrap">
            <table className={`market-table ${mostrarValoracion ? '' : 'market-table-bvl'}`.trim()}>
              <colgroup>
                {columnas.map((column) => (
                  <col
                    key={column.key}
                    style={{
                      width: `${(((PESOS_COLUMNA[column.key] || 8) / totalPeso) * 100).toFixed(4)}%`,
                    }}
                  />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columnas.map((column) => (
                    <SortableTh
                      key={column.key}
                      label={column.label}
                      sortKey={column.key}
                      sort={sort}
                      onSort={onSort}
                      className={column.num ? 'num' : ''}
                      hint={column.hint || ''}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {simbolos.map((row) => {
                  const tone =
                    Number(row.cambio) > 0 ? 'up' : Number(row.cambio) < 0 ? 'down' : '';
                  const upside = upsideDe(row);
                  const upsideTone = upside === null ? '' : upside > 0 ? 'up' : upside < 0 ? 'down' : '';
                  const analista = row.valoracion?.analista || null;
                  const analistaTitle = analista?.objetivo_medio !== null && analista?.objetivo_medio !== undefined
                    ? `Rango ${money(analista.objetivo_bajo, row.moneda)} – ${money(analista.objetivo_alto, row.moneda)}${
                        analista.numero_analistas != null
                          ? ` · ${analista.numero_analistas} analistas`
                          : ''
                      } · Recomendacion: ${recomendacionLabel(analista.recomendacion)}`
                    : 'Sin datos de analistas';
                  return (
                    <tr key={row.simbolo}>
                      <td className="market-name">
                        <div className="market-name-inner">
                          <button
                            type="button"
                            className={`fav-btn ${row.favorito ? 'active' : ''}`}
                            onClick={() => onToggleFavorito(row)}
                            disabled={!row.simbolo_id || Boolean(favBusy[row.simbolo])}
                            aria-label={
                              row.favorito ? 'Quitar de favoritos' : 'Agregar a favoritos'
                            }
                            aria-pressed={Boolean(row.favorito)}
                            title={row.favorito ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                          >
                            <Star size={15} fill={row.favorito ? 'currentColor' : 'none'} />
                          </button>
                          <div className="market-name-text">
                            <strong title={row.nombre}>{row.nombre}</strong>
                            <small className="market-symbol">{row.simbolo}</small>
                          </div>
                        </div>
                      </td>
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
                      {mostrarRango52 && (
                        <td className="num rango52-td">
                          {row.minimo_52s !== null &&
                          row.minimo_52s !== undefined &&
                          row.maximo_52s !== null &&
                          row.maximo_52s !== undefined ? (
                            <span className="range52">
                              {number(row.minimo_52s)} - {number(row.maximo_52s)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      {esBvl && (
                        <td className="num">
                          {row.eps_ttm === null || row.eps_ttm === undefined
                            ? '—'
                            : money(row.eps_ttm, row.moneda)}
                        </td>
                      )}
                      {esBvl && (
                        <td className="num">{compactMoney(row.market_cap, row.moneda)}</td>
                      )}
                      {mostrarValoracion && (
                        <td className="fv-td">
                          <FairValueCell
                            valoracion={row.valoracion}
                            simbolo={row.simbolo}
                            onOpen={() => setDetalle({ simbolo: row.simbolo, precio: row.ultimo })}
                          />
                        </td>
                      )}
                      {mostrarValoracion && (
                        <td className="num analyst-td" title={analistaTitle}>
                          {analista?.objetivo_medio !== null && analista?.objetivo_medio !== undefined
                            ? money(analista.objetivo_medio, row.moneda)
                            : '—'}
                        </td>
                      )}
                      {mostrarValoracion && (
                        <td className={`num ${upsideTone}`}>
                          {upside === null
                            ? '—'
                            : `${upside > 0 ? '+' : ''}${number(upside)}%`}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detalle && (
        <ValoracionDetalleModal
          mercado={mercado}
          simbolo={detalle.simbolo}
          precioActual={detalle.precio}
          onClose={() => setDetalle(null)}
          onChanged={() => load(mercado, { silent: true })}
        />
      )}
    </div>
  );
}
