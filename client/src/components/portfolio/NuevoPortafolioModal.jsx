import { useEffect, useState } from 'react';
import Modal from '../Modal.jsx';
import { plantillasApi, portafoliosApi } from '../../services/api.js';
import { brokerTienePlantilla } from '../../utils/plantillas.js';

export default function NuevoPortafolioModal({ onClose, onCreated }) {
  const [brokers, setBrokers] = useState([]);
  const [brokersLoading, setBrokersLoading] = useState(true);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [brokerId, setBrokerId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    plantillasApi
      .list()
      .then((data) => {
        if (!alive) return;
        const list = (data.brokers || []).filter(brokerTienePlantilla);
        setBrokers(list);
        if (list[0]) setBrokerId(list[0].id);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setBrokersLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    if (!nombre.trim() || !brokerId) return;
    setError('');
    setBusy(true);
    try {
      const data = await portafoliosApi.create({
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || undefined,
        broker_id: brokerId,
      });
      onCreated(data.portafolio.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Nuevo portafolio" onClose={onClose}>
      <form className="modal-form" onSubmit={onSubmit}>
        <div className="modal-grid">
          <label>
            Nombre
            <input
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Ej. Cartera 1"
              required
            />
          </label>
          <label>
            Broker
            <select
              value={brokerId}
              onChange={(event) => setBrokerId(event.target.value)}
              disabled={brokersLoading || brokers.length === 0}
              required
            >
              {brokers.length === 0 && <option value="">Sin brokers con plantilla</option>}
              {brokers.map((broker) => (
                <option key={broker.id} value={broker.id}>
                  {broker.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Descripcion (opcional)
          <input
            value={descripcion}
            onChange={(event) => setDescripcion(event.target.value)}
            placeholder="Ej. Acciones BVL en Trii"
          />
        </label>

        {!brokersLoading && brokers.length === 0 && (
          <p className="muted modal-hint">
            No hay brokers con una plantilla y costos configurados. Crea una plantilla en el
            modulo{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                onClose();
                window.location.hash = '#/plantillas';
              }}
            >
              Plantillas
            </button>{' '}
            para poder crear un portafolio.
          </p>
        )}

        {error && <div className="error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={busy || brokersLoading || brokers.length === 0 || !brokerId}
          >
            {busy ? 'Creando…' : 'Crear portafolio'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
