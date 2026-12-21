import { useState } from 'react';
import Modal from '../Modal.jsx';
import { activosApi, portafoliosApi } from '../../services/api.js';
import { money, todayIso } from '../../utils/format.js';
import { resolverPlantilla, resolverVersionPlantilla } from '../../utils/plantillas.js';

const MONEDAS = ['USD', 'PEN'];
const TIPOS_ACTIVO = ['accion', 'etf', 'bono', 'cripto', 'fondo'];

export default function AccionModal({
  portafolioId,
  activos,
  saldos,
  broker,
  plantillas,
  onClose,
  onDone,
}) {
  const [activoId, setActivoId] = useState(activos[0]?.id || '__new__');
  const [nuevo, setNuevo] = useState({
    simbolo: '',
    nombre: '',
    tipo: 'accion',
    mercado: 'extranjero',
    bolsa: '',
    moneda: 'USD',
  });
  const [tipo, setTipo] = useState('compra');
  const [fecha, setFecha] = useState(todayIso());
  const [cantidad, setCantidad] = useState('');
  const [precio, setPrecio] = useState('');
  const [usarEfectivo, setUsarEfectivo] = useState('disponible');
  const [montoFondo, setMontoFondo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const esNuevo = activoId === '__new__';
  const activo = activos.find((item) => item.id === activoId);
  const moneda = esNuevo ? nuevo.moneda : activo?.moneda || 'USD';
  const disponible = Number(saldos?.[moneda] || 0);

  const version = resolverVersionPlantilla(plantillas, fecha);
  const plantilla = resolverPlantilla(plantillas, fecha, moneda);
  const pct = plantilla
    ? tipo === 'compra'
      ? Number(plantilla.comision_compra_pct || 0)
      : Number(plantilla.comision_venta_pct || 0)
    : 0;
  const importe = (Number(cantidad) || 0) * (Number(precio) || 0);
  const comisionCalculada = importe * (pct / 100);
  const costoOperacion = plantilla ? Number(plantilla.costo_operacion || 0) : 0;
  const impuestoPct = plantilla ? Number(plantilla.impuesto_pct || 0) : 0;
  const impuestoCalculado = importe * (impuestoPct / 100);
  const totalCalculado =
    tipo === 'compra'
      ? importe + comisionCalculada + costoOperacion + impuestoCalculado
      : importe - comisionCalculada - costoOperacion - impuestoCalculado;
  const costoDeposito = plantilla ? Number(plantilla.costo_deposito || 0) : 0;

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      let finalActivoId = activoId;
      if (esNuevo) {
        const creado = await activosApi.create(nuevo);
        finalActivoId = creado.activo.id;
      }

      await portafoliosApi.addTransaccion(portafolioId, {
        activo_id: finalActivoId,
        tipo,
        fecha,
        cantidad: Number(cantidad),
        precio_unitario: Number(precio),
        usarEfectivo: tipo === 'compra' ? usarEfectivo : 'disponible',
        montoFondo:
          tipo === 'compra' && usarEfectivo === 'nuevo_fondo' ? Number(montoFondo) : undefined,
      });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Agregar movimiento" onClose={onClose}>
      <form className="modal-form" onSubmit={onSubmit}>
        <div className="modal-grid">
          <label>
            Empresa / Accion
            <select value={activoId} onChange={(event) => setActivoId(event.target.value)} required>
              <option value="" disabled>
                Seleccione
              </option>
              {activos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.simbolo} — {item.nombre}
                </option>
              ))}
              <option value="__new__">＋ Nueva empresa / accion</option>
            </select>
          </label>
          <div className="field-block">
            <span className="field-label">Tipo de movimiento</span>
            <div className="segmented">
              <button
                type="button"
                className={tipo === 'compra' ? 'seg active' : 'seg'}
                onClick={() => setTipo('compra')}
              >
                Compra
              </button>
              <button
                type="button"
                className={tipo === 'venta' ? 'seg active' : 'seg'}
                onClick={() => setTipo('venta')}
              >
                Venta
              </button>
            </div>
          </div>
        </div>

        {esNuevo && (
          <div className="new-asset-box">
            <div className="modal-grid">
              <label>
                Simbolo
                <input
                  value={nuevo.simbolo}
                  onChange={(event) =>
                    setNuevo((prev) => ({ ...prev, simbolo: event.target.value.toUpperCase() }))
                  }
                  placeholder="Ej. AAPL"
                  required
                />
              </label>
              <label>
                Nombre
                <input
                  value={nuevo.nombre}
                  onChange={(event) => setNuevo((prev) => ({ ...prev, nombre: event.target.value }))}
                  placeholder="Ej. Apple Inc."
                  required
                />
              </label>
              <label>
                Tipo de activo
                <select
                  value={nuevo.tipo}
                  onChange={(event) => setNuevo((prev) => ({ ...prev, tipo: event.target.value }))}
                >
                  {TIPOS_ACTIVO.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Mercado
                <select
                  value={nuevo.mercado}
                  onChange={(event) => setNuevo((prev) => ({ ...prev, mercado: event.target.value }))}
                >
                  <option value="extranjero">Extranjero</option>
                  <option value="local">Local</option>
                </select>
              </label>
              <label>
                Bolsa
                <input
                  value={nuevo.bolsa}
                  onChange={(event) => setNuevo((prev) => ({ ...prev, bolsa: event.target.value }))}
                  placeholder="Ej. BVL, NYSE"
                />
              </label>
              <label>
                Moneda
                <select
                  value={nuevo.moneda}
                  onChange={(event) => setNuevo((prev) => ({ ...prev, moneda: event.target.value }))}
                >
                  {MONEDAS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}

        <div className="modal-grid">
          <label>
            Fecha
            <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} required />
          </label>
          <label>
            Cantidad
            <input
              type="number"
              step="any"
              min="0"
              value={cantidad}
              onChange={(event) => setCantidad(event.target.value)}
              required
            />
          </label>
          <label>
            Precio ({moneda})
            <input
              type="number"
              step="any"
              min="0"
              value={precio}
              onChange={(event) => setPrecio(event.target.value)}
              required
            />
          </label>
          <label>
            Comision de broker{plantilla ? ` (${pct.toFixed(2)}% · ${plantilla.nombre})` : ''}
            <input value={money(comisionCalculada, moneda)} readOnly className="readonly" />
          </label>
        </div>

        <div className="modal-grid">
          <label>
            Costo de operacion ({moneda})
            <input value={money(costoOperacion, moneda)} readOnly className="readonly" />
          </label>
          <label>
            Impuesto{plantilla ? ` (${impuestoPct.toFixed(2)}%)` : ''}
            <input value={money(impuestoCalculado, moneda)} readOnly className="readonly" />
          </label>
          <label>
            {tipo === 'compra' ? 'Total compra' : 'Total venta'} ({moneda})
            <input value={money(totalCalculado, moneda)} readOnly className="readonly" />
          </label>
        </div>

        {!broker && (
          <div className="error">
            Este portafolio no tiene un broker asignado. Asignalo en la cabecera del portafolio
            para calcular comisiones.
          </div>
        )}
        {broker && !version && (
          <div className="error">
            No hay una plantilla vigente de {broker.nombre} para la fecha seleccionada.
          </div>
        )}
        {broker && version && !plantilla && (
          <div className="error">
            La plantilla {version.nombre} no tiene configuracion para {moneda}.
          </div>
        )}

        {tipo === 'compra' && (
          <div className="cash-box">
            <span className="field-label">Selecciona el efectivo a utilizar</span>
            <div className="modal-grid">
              <div className="segmented">
                <button
                  type="button"
                  className={usarEfectivo === 'disponible' ? 'seg active' : 'seg'}
                  onClick={() => setUsarEfectivo('disponible')}
                >
                  Disponible
                </button>
                <button
                  type="button"
                  className={usarEfectivo === 'nuevo_fondo' ? 'seg active' : 'seg'}
                  onClick={() => setUsarEfectivo('nuevo_fondo')}
                >
                  Nuevo fondo
                </button>
              </div>
              <label>
                Efectivo disponible ({moneda})
                <input value={money(disponible, moneda)} readOnly className="readonly" />
              </label>
            </div>
            {usarEfectivo === 'nuevo_fondo' && (
              <>
                <label>
                  Monto del nuevo fondo ({moneda})
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={montoFondo}
                    onChange={(event) => setMontoFondo(event.target.value)}
                    required
                  />
                </label>
                {plantilla && (
                  <p className="muted modal-hint">
                    Costo de deposito ({moneda}): {money(costoDeposito, moneda)} · Neto acreditado:{' '}
                    {money((Number(montoFondo) || 0) - costoDeposito, moneda)}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {error && <div className="error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy || !plantilla}>
            {busy ? 'Agregando…' : 'Agregar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
