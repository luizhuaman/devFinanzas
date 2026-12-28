import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Modal from './Modal.jsx';
import { FairValueRange } from './FairValueCell.jsx';
import { valoracionApi } from '../services/api.js';
import { recomendacionLabel } from '../utils/analistas.js';

function money(value, moneda = 'USD', decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: moneda || 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Number(value));
  } catch {
    return Number(value).toFixed(decimals);
  }
}

function compactMoney(value, moneda = 'USD') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: moneda || 'USD',
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return String(value);
  }
}

function number(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

function compactNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(
    Number(value)
  );
}

function percent(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${number(value, digits)}%`;
}

function pctInput(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '';
  return String(Number((Number(value) * 100).toFixed(4)));
}

function formDesdeSupuestos(supuestos) {
  const s = supuestos || {};
  const m = s.multiplos || {};
  const salida = s.multiplos_salida || {};
  return {
    wacc: pctInput(s.wacc),
    crecimiento: pctInput(s.crecimiento),
    crecimiento_terminal: pctInput(s.crecimiento_terminal),
    margen_fcf: pctInput(s.margen_fcf),
    margen_ebitda: pctInput(s.margen_ebitda),
    pe: m.pe ?? '',
    ps: m.ps ?? '',
    pb: m.pb ?? '',
    ev_ebitda: m.ev_ebitda ?? '',
    ev_ebit: m.ev_ebit ?? '',
    ev_revenue: m.ev_revenue ?? '',
    ev_revenue_salida: salida.ev_revenue ?? '',
    ev_ebitda_salida: salida.ev_ebitda ?? '',
  };
}

function numeroForm(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function supuestosDesdeForm(form) {
  return {
    wacc: numeroForm(form.wacc) / 100,
    crecimiento: numeroForm(form.crecimiento) / 100,
    crecimiento_terminal: numeroForm(form.crecimiento_terminal) / 100,
    margen_fcf: numeroForm(form.margen_fcf) / 100,
    margen_ebitda: numeroForm(form.margen_ebitda) / 100,
    multiplos: {
      pe: numeroForm(form.pe),
      ps: numeroForm(form.ps),
      pb: numeroForm(form.pb),
      ev_ebitda: numeroForm(form.ev_ebitda),
      ev_ebit: numeroForm(form.ev_ebit),
      ev_revenue: numeroForm(form.ev_revenue),
    },
    multiplos_salida: {
      ev_revenue: numeroForm(form.ev_revenue_salida),
      ev_ebitda: numeroForm(form.ev_ebitda_salida),
    },
  };
}

function Field({ name, label, value, onChange, suffix = '' }) {
  const id = `valoracion-${name}`;
  return (
    <label className="valoracion-field" htmlFor={id}>
      <span>{label}</span>
      <div className="valoracion-input-wrap">
        <input
          id={id}
          type="number"
          step="any"
          value={value}
          onChange={(event) => onChange(name, event.target.value)}
        />
        {suffix && <em>{suffix}</em>}
      </div>
    </label>
  );
}

export default function ValoracionDetalleModal({
  mercado,
  simbolo,
  precioActual,
  onClose,
  onChanged,
}) {
  const [detalle, setDetalle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [showAssumptions, setShowAssumptions] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setDetalle(null);
    setForm(null);
    setFormError('');
    valoracionApi
      .detalle(mercado, simbolo)
      .then((result) => {
        if (!alive) return;
        setDetalle(result);
        setForm(formDesdeSupuestos(result.supuestos));
      })
      .catch((err) => {
        if (!alive) return;
        setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [mercado, simbolo]);

  function onChangeField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function onGuardar(event) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError('');
    try {
      const result = await valoracionApi.guardarSupuestos(
        mercado,
        simbolo,
        supuestosDesdeForm(form)
      );
      setDetalle(result);
      setForm(formDesdeSupuestos(result.supuestos));
      if (onChanged) onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function onRestaurar() {
    setSaving(true);
    setFormError('');
    try {
      const result = await valoracionApi.restaurarSupuestos(mercado, simbolo);
      setDetalle(result);
      setForm(formDesdeSupuestos(result.supuestos));
      if (onChanged) onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const moneda = detalle?.moneda || 'USD';
  const precio =
    Number(precioActual) > 0
      ? Number(precioActual)
      : Number(detalle?.precio) > 0
        ? Number(detalle.precio)
        : null;
  const potencial =
    precio && detalle?.promedio !== null && detalle?.promedio !== undefined
      ? (Number(detalle.promedio) / precio - 1) * 100
      : null;
  const tone = potencial === null ? '' : potencial > 0 ? 'up' : potencial < 0 ? 'down' : '';
  const f = detalle?.fundamentales || {};
  const deudaNeta =
    f.deuda_total !== null && f.caja_inversiones !== null
      ? Number(f.deuda_total) - Number(f.caja_inversiones)
      : null;
  const analista = detalle?.analista || null;
  const analistaPotencial =
    analista?.objetivo_medio !== null &&
    analista?.objetivo_medio !== undefined &&
    precio > 0
      ? (Number(analista.objetivo_medio) / precio - 1) * 100
      : null;
  const analistaTone =
    analistaPotencial === null ? '' : analistaPotencial > 0 ? 'up' : analistaPotencial < 0 ? 'down' : '';
  const conteoAnalistas = analista?.conteo || null;
  const analystBlock =
    mercado === 'nyse' ? (
      <section className="valoracion-section analyst-section">
        <h3>
          Perspectivas de analistas{' '}
          <span className="analyst-ref">Referencia · Yahoo Finance</span>
        </h3>
        {!analista ? (
          <p className="valoracion-note">Sin datos de analistas para este simbolo.</p>
        ) : (
          <>
            <div className="analyst-grid">
              <div className="analyst-main">
                <span className="muted">Objetivo medio</span>
                <strong className="analyst-target">{money(analista.objetivo_medio, moneda)}</strong>
                <span className="muted">
                  Rango: {money(analista.objetivo_bajo, moneda)} – {money(analista.objetivo_alto, moneda)}
                </span>
              </div>
              <div className="analyst-stat">
                <span className="muted">Precio actual</span>
                <strong>{money(precio, moneda)}</strong>
              </div>
              <div className="analyst-stat">
                <span className="muted">Potencial vs objetivo</span>
                <strong className={analistaTone}>
                  {analistaPotencial === null
                    ? '—'
                    : `${analistaPotencial > 0 ? '+' : ''}${percent(analistaPotencial)}`}
                </strong>
              </div>
              <div className="analyst-stat">
                <span className="muted">Analistas</span>
                <strong>{analista.numero_analistas ?? '—'}</strong>
              </div>
              <div className="analyst-stat">
                <span className="muted">Recomendacion</span>
                <strong>{recomendacionLabel(analista.recomendacion)}</strong>
                {analista.recomendacion_media !== null &&
                  analista.recomendacion_media !== undefined && (
                    <small className="muted">Media {number(analista.recomendacion_media)}</small>
                  )}
              </div>
            </div>
            {analista.objetivo_medio !== null &&
              analista.objetivo_medio !== undefined &&
              analista.objetivo_bajo !== null &&
              analista.objetivo_bajo !== undefined &&
              analista.objetivo_alto !== null &&
              analista.objetivo_alto !== undefined && (
                <FairValueRange
                  valor={analista.objetivo_medio}
                  minimo={analista.objetivo_bajo}
                  maximo={analista.objetivo_alto}
                  moneda={moneda}
                  large
                />
              )}
            {conteoAnalistas && (
              <div className="analyst-counts">
                {[
                  ['Compra fuerte', conteoAnalistas.strongBuy],
                  ['Compra', conteoAnalistas.buy],
                  ['Mantener', conteoAnalistas.hold],
                  ['Venta', conteoAnalistas.sell],
                  ['Venta fuerte', conteoAnalistas.strongSell],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span className="muted">{label}</span>
                    <strong>{value ?? 0}</strong>
                  </div>
                ))}
              </div>
            )}
            <p className="valoracion-note">
              Consenso de analistas de Yahoo Finance como referencia; no forma parte del Fair value
              de los 12 modelos.
              {f.fecha_precio ? ` Actualizado: ${String(f.fecha_precio).slice(0, 10)}.` : ''}
            </p>
          </>
        )}
      </section>
    ) : null;

  return (
    <Modal
      title={`Valoracion · ${detalle?.nombre || simbolo}`}
      onClose={onClose}
      className="valoracion-modal"
    >
      {loading && <p className="muted">Cargando valoracion…</p>}
      {error && (
        <div className="card error">
          <p>{error}</p>
        </div>
      )}

      {detalle && !loading && (
        <div className="valoracion-detail">
          {!detalle.disponible ? (
            <>
              <div className="valoracion-empty">
                <p className="muted">
                  {detalle.motivo || 'Sin valoracion disponible para este simbolo.'}
                </p>
                {f.ingresos !== undefined && (
                  <p className="muted">
                    No hay fundamentales TTM suficientes para calcular los 12 modelos. El fair value se
                    mostrara cuando exista una valoracion guardada.
                  </p>
                )}
              </div>
              {analystBlock}
            </>
          ) : (
            <>
              <section className="valoracion-summary">
                <div className="valoracion-summary-main">
                  <span className="valoracion-eyebrow">Fair value</span>
                  <strong className="valoracion-fair">{money(detalle.promedio, moneda)}</strong>
                  <span className="muted">
                    Promedio de {detalle.modelos_incluidos} de {detalle.modelos_total} modelos
                  </span>
                  <span className="muted">
                    Rango: {money(detalle.minimo, moneda)} – {money(detalle.maximo, moneda)}
                  </span>
                </div>
                <div className="valoracion-summary-side">
                  <div>
                    <span className="muted">Precio actual</span>
                    <strong>{money(precio, moneda)}</strong>
                  </div>
                  <div>
                    <span className="muted">Potencial</span>
                    <strong className={tone}>
                      {potencial === null
                        ? '—'
                        : `${potencial > 0 ? '+' : ''}${percent(potencial)}`}
                    </strong>
                  </div>
                  <div>
                    <span className="muted">Mediana</span>
                    <strong>{money(detalle.mediana, moneda)}</strong>
                  </div>
                </div>
              </section>

              <FairValueRange
                valor={detalle.promedio}
                minimo={detalle.minimo}
                maximo={detalle.maximo}
                moneda={moneda}
                large
              />

              {analystBlock}

              <div className="valoracion-meta">
                <span>Corte: {detalle.fecha_corte || '—'}</span>
                <span>TTM: {detalle.periodo_fin || '—'}</span>
                <span>Fuente: {detalle.fuente || '—'}</span>
                {detalle.tiene_overrides || detalle.es_override ? (
                  <span className="valoracion-badge">Supuestos personalizados</span>
                ) : (
                  <span className="valoracion-badge base">Supuestos base</span>
                )}
              </div>

              <section className="valoracion-section">
                <h3>Modelos usados</h3>
                <div className="valoracion-table-wrap">
                  <table className="valoracion-models">
                    <thead>
                      <tr>
                        <th>Modelo</th>
                        <th className="num">Valor</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detalle.modelos || []).map((modelo) => (
                        <tr
                          key={modelo.clave}
                          className={modelo.incluido ? '' : 'excluded'}
                        >
                          <td>{modelo.nombre}</td>
                          <td className="num">
                            {modelo.incluido ? money(modelo.valor, moneda) : '—'}
                          </td>
                          <td className="valoracion-model-status">
                            {modelo.incluido ? 'Incluido' : modelo.motivo || 'No considerado'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="valoracion-note">
                  El fair value es el promedio simple de los modelos con datos. EPV y DDM Stable
                  Growth se excluyen siempre. Los modelos sin datos no se consideran en el promedio.
                </p>
              </section>

              <section className="valoracion-section">
                <h3>Fundamentales TTM usados</h3>
                <div className="valoracion-fundamentals">
                  <div><span>Ingresos</span><strong>{compactMoney(f.ingresos, moneda)}</strong></div>
                  <div><span>EBITDA</span><strong>{compactMoney(f.ebitda, moneda)}</strong></div>
                  <div><span>EBIT</span><strong>{compactMoney(f.ebit, moneda)}</strong></div>
                  <div><span>Utilidad neta</span><strong>{compactMoney(f.utilidad_neta, moneda)}</strong></div>
                  <div><span>FCF</span><strong>{compactMoney(f.fcf, moneda)}</strong></div>
                  <div><span>Caja e inversiones</span><strong>{compactMoney(f.caja_inversiones, moneda)}</strong></div>
                  <div><span>Deuda total</span><strong>{compactMoney(f.deuda_total, moneda)}</strong></div>
                  <div>
                    <span>{deudaNeta !== null && deudaNeta < 0 ? 'Caja neta' : 'Deuda neta'}</span>
                    <strong>{compactMoney(deudaNeta === null ? null : Math.abs(deudaNeta), moneda)}</strong>
                  </div>
                  <div><span>Patrimonio</span><strong>{compactMoney(f.patrimonio, moneda)}</strong></div>
                  <div><span>Acciones</span><strong>{compactNumber(f.acciones)}</strong></div>
                  <div><span>EPS</span><strong>{money(f.eps, moneda)}</strong></div>
                  <div><span>Valor contable/acción</span><strong>{money(f.valor_contable_por_accion, moneda)}</strong></div>
                  <div><span>Impuesto efectivo</span><strong>{percent((f.tasa_impuesto ?? 0) * 100)}</strong></div>
                  <div><span>Beta</span><strong>{number(f.beta)}</strong></div>
                </div>
                {f.sector && (
                  <p className="valoracion-note">
                    Sector: {f.sector}{f.industria ? ` · ${f.industria}` : ''}
                    {f.fecha_precio ? ` · Precio de referencia: ${String(f.fecha_precio).slice(0, 10)}` : ''}
                  </p>
                )}
              </section>

              {form && (
                <section className="valoracion-section">
                  <details
                    className="valoracion-assumptions"
                    open={showAssumptions}
                    onToggle={(event) => setShowAssumptions(event.currentTarget.open)}
                  >
                    <summary>Supuestos de valoracion</summary>
                    <form className="valoracion-form" onSubmit={onGuardar}>
                      <h4>Parametros generales</h4>
                      <div className="valoracion-form-grid">
                        <Field name="wacc" label="WACC" suffix="%" value={form.wacc} onChange={onChangeField} />
                        <Field name="crecimiento" label="Crecimiento ingresos" suffix="%" value={form.crecimiento} onChange={onChangeField} />
                        <Field name="crecimiento_terminal" label="Crecimiento terminal" suffix="%" value={form.crecimiento_terminal} onChange={onChangeField} />
                        <Field name="margen_fcf" label="Margen FCF" suffix="%" value={form.margen_fcf} onChange={onChangeField} />
                        <Field name="margen_ebitda" label="Margen EBITDA" suffix="%" value={form.margen_ebitda} onChange={onChangeField} />
                      </div>

                      <h4>Múltiplos comparables</h4>
                      <div className="valoracion-form-grid">
                        <Field name="pe" label="P/E" suffix="x" value={form.pe} onChange={onChangeField} />
                        <Field name="ps" label="P/S" suffix="x" value={form.ps} onChange={onChangeField} />
                        <Field name="pb" label="P/B" suffix="x" value={form.pb} onChange={onChangeField} />
                        <Field name="ev_ebitda" label="EV/EBITDA" suffix="x" value={form.ev_ebitda} onChange={onChangeField} />
                        <Field name="ev_ebit" label="EV/EBIT" suffix="x" value={form.ev_ebit} onChange={onChangeField} />
                        <Field name="ev_revenue" label="EV/Revenue" suffix="x" value={form.ev_revenue} onChange={onChangeField} />
                      </div>

                      <h4>Múltiplos de salida DCF</h4>
                      <div className="valoracion-form-grid">
                        <Field name="ev_revenue_salida" label="EV/Revenue salida" suffix="x" value={form.ev_revenue_salida} onChange={onChangeField} />
                        <Field name="ev_ebitda_salida" label="EV/EBITDA salida" suffix="x" value={form.ev_ebitda_salida} onChange={onChangeField} />
                      </div>

                      {formError && <div className="card error">{formError}</div>}

                      <div className="valoracion-actions">
                        <button type="submit" className="btn primary" disabled={saving}>
                          <RefreshCw size={15} className={saving ? 'spin' : ''} />
                          <span>{saving ? 'Recalculando…' : 'Guardar y recalcular'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={onRestaurar}
                          disabled={saving}
                        >
                          Restaurar base
                        </button>
                      </div>
                    </form>
                  </details>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
