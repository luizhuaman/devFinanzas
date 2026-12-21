import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import {
  TIPOS_EVENTO,
  construirCuadriculaMes,
  desplazarMes,
  etiquetaFuente,
  etiquetaMes,
  etiquetaTipo,
  fechaHoyLocal,
  fechaLarga,
  mesActual,
} from '../utils/calendar.js';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function EventosCalendario({
  eventos,
  mes,
  onMesChange,
  tipo,
  onTipoChange,
  misActivos,
  onMisActivosChange,
  loading,
  error,
}) {
  const hoy = fechaHoyLocal();
  const [selectedDate, setSelectedDate] = useState(() =>
    hoy.startsWith(mes) ? hoy : `${mes}-01`
  );

  useEffect(() => {
    const firstWithEvent = eventos.find((event) => event.fecha.startsWith(mes))?.fecha;
    if (hoy.startsWith(mes)) setSelectedDate(hoy);
    else setSelectedDate(firstWithEvent || `${mes}-01`);
  }, [mes, eventos]);

  const porFecha = new Map();
  for (const event of eventos) {
    if (!porFecha.has(event.fecha)) porFecha.set(event.fecha, []);
    porFecha.get(event.fecha).push(event);
  }
  const cells = construirCuadriculaMes(mes);
  const selectedEvents = porFecha.get(selectedDate) || [];

  return (
    <section className="calendar">
      <div className="calendar-head">
        <div className="calendar-month-nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => onMesChange(desplazarMes(mes, -1))}
            aria-label="Mes anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <h2 className="calendar-month">{etiquetaMes(mes)}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onMesChange(desplazarMes(mes, 1))}
            aria-label="Mes siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          type="button"
          className="btn ghost calendar-today-btn"
          onClick={() => onMesChange(mesActual())}
        >
          Hoy
        </button>
      </div>

      <div className="calendar-filters">
        <select
          className="news-select"
          value={tipo}
          onChange={(event) => onTipoChange(event.target.value)}
          aria-label="Filtrar eventos por tipo"
        >
          {TIPOS_EVENTO.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={misActivos}
            onChange={(event) => onMisActivosChange(event.target.checked)}
          />
          <span>Mis activos</span>
        </label>
      </div>

      {error && <div className="card error">{error}</div>}

      <div className="calendar-legend" aria-label="Tipos de evento">
        {TIPOS_EVENTO.filter((item) => item.key !== 'todos').map((item) => (
          <span key={item.key} className={`calendar-legend-item tipo-${item.key}`}>
            <i />
            {item.label}
          </span>
        ))}
      </div>

      <div className="calendar-grid" role="grid" aria-label={`Calendario de ${etiquetaMes(mes)}`}>
        {DIAS.map((dia) => (
          <div className="calendar-weekday" key={dia} role="columnheader">
            {dia}
          </div>
        ))}
        {cells.map((cell) => {
          const dayEvents = porFecha.get(cell.fecha) || [];
          const classes = [
            'calendar-day',
            cell.delMes ? 'outside' : '',
            cell.fecha === hoy ? 'today' : '',
            cell.fecha === selectedDate ? 'selected' : '',
            dayEvents.length > 0 ? 'has-events' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={cell.fecha}
              type="button"
              className={classes}
              onClick={() => setSelectedDate(cell.fecha)}
              aria-label={`${fechaLarga(cell.fecha)}, ${dayEvents.length} eventos`}
              aria-pressed={cell.fecha === selectedDate}
            >
              <span className="calendar-day-num">{cell.dia}</span>
              <span className="calendar-day-events">
                {dayEvents.slice(0, 2).map((event) => (
                  <span
                    key={event.id}
                    className={`calendar-event-pill tipo-${event.tipo}`}
                    title={event.titulo}
                  >
                    {event.simbolo || event.titulo}
                  </span>
                ))}
                {dayEvents.length > 2 && (
                  <span className="calendar-more">+{dayEvents.length - 2}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="calendar-detail">
        <div className="calendar-detail-head">
          <h3>{fechaLarga(selectedDate)}</h3>
          {!loading && (
            <span className="muted">
              {selectedEvents.length} {selectedEvents.length === 1 ? 'evento' : 'eventos'}
            </span>
          )}
        </div>

        {loading ? (
          <p className="muted">Cargando eventos…</p>
        ) : selectedEvents.length === 0 ? (
          <p className="muted">Sin eventos para este día.</p>
        ) : (
          <div className="calendar-event-list">
            {selectedEvents.map((event) => (
              <article
                key={event.id}
                className={`calendar-event-card tipo-${event.tipo}`}
              >
                <div className="calendar-event-meta">
                  <span className={`calendar-type-badge tipo-${event.tipo}`}>
                    {etiquetaTipo(event.tipo)}
                  </span>
                  {event.simbolo && <span className="news-symbol">{event.simbolo}</span>}
                  {event.mercado && (
                    <span className="muted">{event.mercado.toUpperCase()}</span>
                  )}
                  {event.estimado && <span className="calendar-estimate">Estimado</span>}
                </div>
                <h4>{event.titulo}</h4>
                {event.empresa && event.empresa !== event.simbolo && (
                  <p className="calendar-company">{event.empresa}</p>
                )}
                {event.descripcion && <p className="calendar-desc">{event.descripcion}</p>}
                <div className="calendar-source">
                  <span>Fuente: {etiquetaFuente(event.fuente)}</span>
                  {event.fuente_url && (
                    <a href={event.fuente_url} target="_blank" rel="noreferrer">
                      Ver fuente <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
