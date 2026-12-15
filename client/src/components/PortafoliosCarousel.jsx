import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Wallet } from 'lucide-react';
import NuevoPortafolioModal from './portfolio/NuevoPortafolioModal.jsx';

export default function PortafoliosCarousel({ items, activeId, onSelect, onCreated }) {
  const scrollerRef = useRef(null);
  const [creating, setCreating] = useState(false);

  function scrollBy(direction) {
    if (!scrollerRef.current) return;
    scrollerRef.current.scrollBy({ left: direction * 220, behavior: 'smooth' });
  }

  return (
    <div className="pf-carousel">
      <div className="pf-carousel-bar">
        <button
          type="button"
          className="carousel-arrow"
          onClick={() => scrollBy(-1)}
          aria-label="Portafolios anteriores"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="pf-carousel-tabs" ref={scrollerRef} role="tablist" aria-label="Portafolios">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeId === item.id}
              className={`pf-tab ${activeId === item.id ? 'active' : ''}`}
              onClick={() => onSelect(item.id)}
            >
              <span className="pf-tab-name">
                <Wallet size={16} /> {item.nombre}
              </span>
              <small>{item.broker_nombre || 'Sin broker'}</small>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="carousel-arrow"
          onClick={() => scrollBy(1)}
          aria-label="Portafolios siguientes"
        >
          <ChevronRight size={18} />
        </button>

        <button
          type="button"
          className="pf-carousel-add"
          onClick={() => setCreating(true)}
          aria-label="Nuevo portafolio"
          title="Nuevo portafolio"
        >
          <Plus size={20} />
        </button>
      </div>

      {creating && (
        <NuevoPortafolioModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            onCreated(id);
          }}
        />
      )}
    </div>
  );
}
