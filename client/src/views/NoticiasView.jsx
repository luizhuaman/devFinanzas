import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { noticiasApi } from '../services/api';

const TABS = [
  { key: 'noticias', label: 'NOTICIAS', available: true },
  { key: 'eventos', label: 'EVENTOS', available: false },
  { key: 'ranking', label: 'RANKING', available: false },
];

const CATEGORIAS_DEFAULT = ['Empresas', 'Economía', 'Mercados', 'Política', 'Tecnología'];

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  if (!year || !month || !day) return String(value);
  return `${day}/${month}/${year}`;
}

export default function NoticiasView() {
  const [tab, setTab] = useState('noticias');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [categoria, setCategoria] = useState('Todos');
  const [misActivos, setMisActivos] = useState(false);
  const [categorias, setCategorias] = useState(CATEGORIAS_DEFAULT);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (tab !== 'noticias') return undefined;
    let active = true;
    setLoading(true);
    setError('');

    noticiasApi
      .list({ q: query, categoria, misActivos })
      .then((data) => {
        if (!active) return;
        setItems(data.noticias || []);
        setTotal(data.total ?? (data.noticias || []).length);
        if (Array.isArray(data.categorias) && data.categorias.length > 0) {
          setCategorias(data.categorias);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setItems([]);
        setTotal(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, query, categoria, misActivos]);

  return (
    <div className="stack news-view">
      <div className="news-tabs" role="tablist" aria-label="Secciones de noticias">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            disabled={!item.available}
            title={item.available ? item.label : 'Próximamente'}
            className={`news-tab ${tab === item.key ? 'active' : ''}`}
            onClick={() => {
              if (item.available) setTab(item.key);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <h1>Noticias relevantes</h1>

      <div className="news-toolbar">
        <div className="news-search">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Búsqueda"
            aria-label="Buscar noticias"
          />
          <button
            type="button"
            className="news-search-btn"
            onClick={() => setSearch('')}
            aria-label="Limpiar búsqueda"
          >
            <X size={18} />
          </button>
          <button type="button" className="news-search-btn" aria-label="Buscar">
            <Search size={18} />
          </button>
        </div>

        <select
          className="news-select"
          value={categoria}
          onChange={(event) => setCategoria(event.target.value)}
          aria-label="Filtrar por categoría"
        >
          <option value="Todos">Todos</option>
          {categorias.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <label className="news-toggle">
        <input
          type="checkbox"
          checked={misActivos}
          onChange={(event) => setMisActivos(event.target.checked)}
        />
        <span>Mis activos</span>
      </label>

      {error && <div className="card error">{error}</div>}

      {loading ? (
        <p className="muted">Cargando noticias…</p>
      ) : items.length === 0 ? (
        <div className="card">
          <p className="muted">
            {misActivos
              ? 'No hay noticias para los activos de tus portafolios.'
              : 'No se encontraron noticias con los filtros seleccionados.'}
          </p>
        </div>
      ) : (
        <>
          <p className="muted news-count">
            {total} {total === 1 ? 'noticia' : 'noticias'}
          </p>
          <div className="news-list">
            {items.map((item) => (
              <article className="news-item" key={item.id}>
                {item.simbolo && <span className="news-symbol">{item.simbolo}</span>}
                <div className="news-meta">
                  <span>
                    Fuente: {item.fuente} | {formatDate(item.fecha_publicacion)}
                  </span>
                  <span className="news-cat">{item.categoria}</span>
                </div>
                {item.url ? (
                  <a
                    className="news-title"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.titulo}
                  </a>
                ) : (
                  <h3 className="news-title">{item.titulo}</h3>
                )}
                {item.resumen && <p className="news-summary">{item.resumen}</p>}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
