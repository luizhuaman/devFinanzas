import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { activosApi, plantillasApi, portafoliosApi } from '../services/api.js';
import { money, number } from '../utils/format.js';
import { brokerTienePlantilla } from '../utils/plantillas.js';
import Modal from '../components/Modal.jsx';
import SortableTh from '../components/SortableTh.jsx';
import InfoTooltip from '../components/InfoTooltip.jsx';
import AccionModal from '../components/portfolio/AccionModal.jsx';
import EfectivoModal from '../components/portfolio/EfectivoModal.jsx';
import DividendoModal from '../components/portfolio/DividendoModal.jsx';
import { sortRows, toggleSort } from '../utils/sort.js';

const TABS = [
  { key: 'posiciones', label: 'Posiciones' },
  { key: 'movimientos', label: 'Movimientos' },
  { key: 'dividendos', label: 'Dividendos' },
];

const PNL_HELP =
  'P&L (ganancia/perdida): valor actual de tus posiciones menos su costo de compra. No incluye efectivo ni dividendos.';

const POSICION_COLUMNS = [
  {
    key: 'nombre',
    label: 'Empresa',
    type: 'string',
    accessor: (row) => row.simbolo || row.nombre || '',
  },
  { key: 'cantidad', label: 'Cantidad', type: 'number', num: true },
  { key: 'costo', label: 'Costo total', type: 'number', num: true },
  { key: 'precio_actual', label: 'Precio actual', type: 'number', num: true },
  { key: 'valor_actual', label: 'Valor actual', type: 'number', num: true },
  { key: 'pnl', label: 'P&L', type: 'number', num: true },
  { key: 'participacion', label: 'Participacion', type: 'number', num: true },
];

const TIPO_LABEL = {
  compra: 'Compra',
  venta: 'Venta',
  deposito: 'Deposito',
  retiro: 'Retiro',
  dividendo_acciones: 'Dividendo (acciones)',
  dividendo_efectivo: 'Dividendo (efectivo)',
};

function movimientoDetalle(m) {
  if (m.tipo === 'compra' || m.tipo === 'venta') {
    let text = `${m.simbolo} · ${number(m.cantidad, 6)} u. × ${money(m.precio_unitario, m.moneda)}`;
    if (Number(m.comision) > 0) text += ` · comision ${money(m.comision, m.moneda)}`;
    if (Number(m.costo_operacion) > 0) {
      text += ` · costo op. ${money(m.costo_operacion, m.moneda)}`;
    }
    if (Number(m.impuesto) > 0) text += ` · impuesto ${money(m.impuesto, m.moneda)}`;
    if (m.plantilla_nombre) text += ` (${m.plantilla_nombre})`;
    return text;
  }
  if (m.tipo === 'dividendo_acciones') {
    return `${m.simbolo} · ${number(m.cantidad, 6)} acciones liberadas`;
  }
  if (m.tipo === 'dividendo_efectivo') {
    return `${m.simbolo} · dividendo en efectivo`;
  }
  let text = `${m.moneda} · ${m.notas || 'Movimiento de efectivo'}`;
  if (Number(m.costo) > 0) text += ` · costo ${money(m.costo, m.moneda)}`;
  if (m.plantilla_nombre) text += ` (${m.plantilla_nombre})`;
  return text;
}

export default function PortafolioDetalleView({ id, onChanged, moneda = 'USD' }) {
  const [detail, setDetail] = useState(null);
  const [activos, setActivos] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('posiciones');
  const [sort, setSort] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null);
  const monedaVista = moneda;
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ nombre: '', descripcion: '', broker_id: '' });
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [d, a, p] = await Promise.all([
        portafoliosApi.detail(id),
        activosApi.list(),
        plantillasApi.list(),
      ]);
      setDetail(d);
      setActivos(a.activos || []);
      setBrokers((p.brokers || []).filter(brokerTienePlantilla));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setDetail(null);
    setModal(null);
    setTab('posiciones');
    load();
  }, [load]);

  async function onAssignBroker(event) {
    const brokerId = event.target.value;
    if (!brokerId) return;
    try {
      await portafoliosApi.update(id, { broker_id: brokerId });
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = () => setMenuOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuOpen]);

  function openModal(kind) {
    setMenuOpen(false);
    setModal(kind);
  }

  function onDone() {
    setModal(null);
    load();
    if (onChanged) onChanged();
  }

  function openEdit() {
    setEditError('');
    setEditForm({
      nombre: detail.portafolio.nombre || '',
      descripcion: detail.portafolio.descripcion || '',
      broker_id: detail.portafolio.broker_id || '',
    });
    setEditing(true);
  }

  async function onSaveEdit(event) {
    event.preventDefault();
    setEditError('');
    setEditBusy(true);
    try {
      await portafoliosApi.update(id, {
        nombre: editForm.nombre.trim(),
        descripcion: editForm.descripcion.trim() || null,
        broker_id: editForm.broker_id || null,
      });
      setEditing(false);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditBusy(false);
    }
  }

  async function onDelete() {
    if (!window.confirm(`Eliminar el portafolio "${detail.portafolio.nombre}" y todos sus movimientos?`)) {
      return;
    }
    try {
      await portafoliosApi.remove(id);
      if (onChanged) onChanged();
      window.location.hash = '#/portafolios';
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading && !detail) {
    return <div className="card">Cargando portafolio…</div>;
  }

  if (error && !detail) {
    return <div className="card error">{error}</div>;
  }

  if (!detail) return null;

  const {
    portafolio,
    broker,
    plantillas,
    saldos,
    posiciones,
    movimientos,
    dividendos,
    totales_por_moneda,
  } = detail;
  const activosMapeados = activos.map((item) => ({ ...item }));
  const tm = totales_por_moneda?.[monedaVista] || {
    valor_acciones: 0,
    costo: 0,
    pnl: 0,
    rentabilidad_pct: 0,
    efectivo: Number(saldos?.[monedaVista] || 0),
  };
  const efTitulo = `Efectivo ${monedaVista}`;
  const posicionesVista = posiciones.filter((row) => row.moneda === monedaVista);
  const posicionesConParticipacion = posicionesVista.map((row) => ({
    ...row,
    participacion:
      tm.valor_acciones > 0 ? (Number(row.valor_actual) / tm.valor_acciones) * 100 : 0,
  }));
  const posicionesOrdenadas = sortRows(posicionesConParticipacion, sort, POSICION_COLUMNS);
  const movimientosVista = movimientos.filter((m) => m.moneda === monedaVista);
  const dividendosVista = dividendos.filter((d) => d.moneda === monedaVista);

  function onSort(key) {
    setSort((prev) => toggleSort(prev, key));
  }

  return (
    <div className="stack pf-detail">
      <div className="pf-detail-head">
        <div>
          <h1>{portafolio.nombre}</h1>
          <p className="muted">{portafolio.descripcion || 'Sin descripcion'}</p>
        </div>
        <div className="pf-detail-actions">
          {broker ? (
            <span className="broker-chip">Broker: {broker.nombre}</span>
          ) : (
            <label className="broker-assign">
              Asignar broker
              <select value="" onChange={onAssignBroker}>
                <option value="" disabled>
                  {brokers.length === 0 ? 'Crea una plantilla primero' : 'Seleccione'}
                </option>
                {brokers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="icon-btn" onClick={openEdit} title="Editar portafolio">
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            onClick={onDelete}
            title="Eliminar portafolio"
          >
            <Trash2 size={16} />
          </button>
          <div className="pf-add" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="btn primary pf-add-btn"
              onClick={() => setMenuOpen((value) => !value)}
            >
              <Plus size={16} /> Agregar movimiento <ChevronDown size={16} />
            </button>
            {menuOpen && (
              <div className="pf-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => openModal('accion')}>
                  Acciones
                </button>
                <button type="button" role="menuitem" onClick={() => openModal('efectivo')}>
                  Efectivo
                </button>
                <button type="button" role="menuitem" onClick={() => openModal('dividendo')}>
                  Dividendo
                </button>
                <button type="button" role="menuitem" disabled title="Proximamente">
                  Intercambio
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && <div className="card error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi">
          <span className="kpi-label">{efTitulo}</span>
          <span className="kpi-value">{money(saldos?.[monedaVista], monedaVista)}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Valor en acciones ({monedaVista})</span>
          <span className="kpi-value">{money(tm.valor_acciones, monedaVista)}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Costo ({monedaVista})</span>
          <span className="kpi-value">{money(tm.costo, monedaVista)}</span>
        </div>
        <div className={`kpi ${tm.pnl >= 0 ? 'up' : 'down'}`}>
          <span className="kpi-label pnl-label">
            P&amp;L {monedaVista} ({Number(tm.rentabilidad_pct || 0).toFixed(2)}%)
            <InfoTooltip text={PNL_HELP} label="Explicacion de P&L" />
          </span>
          <span className="kpi-value">{money(tm.pnl, monedaVista)}</span>
        </div>
      </div>

      <div className="news-tabs" role="tablist" aria-label="Secciones del portafolio">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`news-tab ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'posiciones' && (
        <section className="card market-card">
          {posicionesVista.length === 0 ? (
            <p className="muted">
              Aun no tienes posiciones en {monedaVista} en este portafolio.
            </p>
          ) : (
            <div className="market-table-wrap">
              <table className="market-table pf-table">
                <thead>
                  <tr>
                    {POSICION_COLUMNS.map((column) => (
                      <SortableTh
                        key={column.key}
                        label={column.label}
                        sortKey={column.key}
                        sort={sort}
                        onSort={onSort}
                        className={column.num ? 'num' : ''}
                        hint={column.key === 'pnl' ? PNL_HELP : ''}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {posicionesOrdenadas.map((row) => (
                    <tr key={row.activo_id}>
                      <td className="market-name">
                        <strong>{row.nombre}</strong>
                        <small className="muted">{row.simbolo}</small>
                      </td>
                      <td className="num">{number(row.cantidad, 6)}</td>
                      <td className="num">{money(row.costo, row.moneda)}</td>
                      <td className="num">{money(row.precio_actual, row.moneda)}</td>
                      <td className="num">{money(row.valor_actual, row.moneda)}</td>
                      <td
                        className={`num ${row.pnl >= 0 ? 'up' : 'down'}`}
                        title={PNL_HELP}
                      >
                        {money(row.pnl, row.moneda)}
                      </td>
                      <td className="num">{row.participacion.toFixed(3)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'movimientos' && (
        <section className="card">
          <h2>Movimientos ({monedaVista})</h2>
          {movimientosVista.length === 0 ? (
            <p className="muted">Sin movimientos en {monedaVista}.</p>
          ) : (
            <div className="mov-list">
              {movimientosVista.map((m) => (
                <div className="mov-row" key={m.id}>
                  <div>
                    <span className={`mov-badge mov-${m.tipo}`}>{TIPO_LABEL[m.tipo] || m.tipo}</span>
                    <div className="mov-detail">{movimientoDetalle(m)}</div>
                  </div>
                  <div className="right">
                    <strong>{money(m.monto, m.moneda)}</strong>
                    <small className="muted">{m.fecha}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'dividendos' && (
        <section className="card">
          <h2>Dividendos ({monedaVista})</h2>
          {dividendosVista.length === 0 ? (
            <p className="muted">Sin dividendos en {monedaVista}.</p>
          ) : (
            <div className="mov-list">
              {dividendosVista.map((d) => (
                <div className="mov-row" key={d.id}>
                  <div>
                    <span
                      className={`mov-badge ${
                        d.dividendo_tipo === 'acciones'
                          ? 'mov-dividendo_acciones'
                          : 'mov-dividendo_efectivo'
                      }`}
                    >
                      {d.dividendo_tipo === 'acciones' ? 'Acciones liberadas' : 'Efectivo'}
                    </span>
                    <div className="mov-detail">
                      {d.simbolo} — {d.activo_nombre}
                      {d.notas ? ` · ${d.notas}` : ''}
                    </div>
                  </div>
                  <div className="right">
                    <strong>
                      {d.dividendo_tipo === 'acciones'
                        ? `${number(d.cantidad, 6)} acciones`
                        : money(d.monto, d.moneda)}
                    </strong>
                    <small className="muted">{d.fecha}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {modal === 'accion' && (
        <AccionModal
          portafolioId={id}
          activos={activosMapeados}
          saldos={saldos}
          broker={broker}
          plantillas={plantillas || []}
          onClose={() => setModal(null)}
          onDone={onDone}
        />
      )}
      {modal === 'efectivo' && (
        <EfectivoModal
          portafolioId={id}
          saldos={saldos}
          broker={broker}
          plantillas={plantillas || []}
          onClose={() => setModal(null)}
          onDone={onDone}
        />
      )}
      {modal === 'dividendo' && (
        <DividendoModal
          portafolioId={id}
          activos={activosMapeados}
          onClose={() => setModal(null)}
          onDone={onDone}
        />
      )}

      {editing && (
        <Modal title="Editar portafolio" onClose={() => setEditing(false)}>
          <form className="modal-form" onSubmit={onSaveEdit}>
            <div className="modal-grid">
              <label>
                Nombre
                <input
                  value={editForm.nombre}
                  onChange={(event) =>
                    setEditForm((prev) => ({ ...prev, nombre: event.target.value }))
                  }
                  required
                />
              </label>
              <label>
                Broker / Plantilla
                <select
                  value={editForm.broker_id}
                  onChange={(event) =>
                    setEditForm((prev) => ({ ...prev, broker_id: event.target.value }))
                  }
                  required={brokers.length > 0}
                >
                  <option value="">{brokers.length === 0 ? 'Sin brokers con plantilla' : 'Seleccione'}</option>
                  {brokers.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Descripcion
              <input
                value={editForm.descripcion}
                onChange={(event) =>
                  setEditForm((prev) => ({ ...prev, descripcion: event.target.value }))
                }
              />
            </label>
            {brokers.length === 0 && (
              <p className="muted modal-hint">
                No hay brokers con una plantilla y costos configurados. Crea una plantilla en el
                modulo Plantillas.
              </p>
            )}
            {editError && <div className="error">{editError}</div>}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
                Cancelar
              </button>
              <button className="btn primary" disabled={editBusy}>
                {editBusy ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
