import { useEffect, useState } from 'react';
import { eventosApi } from '../services/api';
import EventosCalendario from '../components/EventosCalendario.jsx';
import { mesActual } from '../utils/calendar.js';

export default function CalendarView() {
  const [mes, setMes] = useState(() => mesActual());
  const [tipo, setTipo] = useState('todos');
  const [misActivos, setMisActivos] = useState(false);
  const [eventos, setEventos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    eventosApi
      .list({ mes, tipo, misActivos })
      .then((data) => {
        if (!active) return;
        setEventos(data.eventos || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setEventos([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mes, tipo, misActivos]);

  return (
    <div className="stack news-view">
      <div>
        <h1>Calendar</h1>
        <p className="muted">Calendario de eventos financieros y seguimiento de tus activos.</p>
      </div>

      <EventosCalendario
        eventos={eventos}
        mes={mes}
        onMesChange={setMes}
        tipo={tipo}
        onTipoChange={setTipo}
        misActivos={misActivos}
        onMisActivosChange={setMisActivos}
        loading={loading}
        error={error}
      />
    </div>
  );
}
