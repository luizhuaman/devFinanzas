import { BookOpen, LineChart, PieChart, ShieldCheck } from 'lucide-react';

const TEMAS = [
  {
    icon: BookOpen,
    titulo: 'Fundamentos de inversión',
    descripcion: 'Conceptos esenciales sobre acciones, bonos, efectivo y cómo leer el mercado.',
  },
  {
    icon: LineChart,
    titulo: 'Valoración de empresas',
    descripcion: 'Múltiplos, flujo de caja descontado y criterios para estimar el valor razonable.',
  },
  {
    icon: ShieldCheck,
    titulo: 'Gestión de riesgo',
    descripcion: 'Diversificación, tamaño de posición y cómo proteger tu portafolio.',
  },
  {
    icon: PieChart,
    titulo: 'Portafolios y diversificación',
    descripcion: 'Cómo combinar activos, monedas y sectores según tus objetivos.',
  },
];

export default function ConocimientoView() {
  return (
    <div className="stack knowledge-view">
      <div>
        <h1>Conocimiento</h1>
        <p className="muted">
          Guías y conceptos para tomar mejores decisiones de inversión.
        </p>
      </div>

      <div className="knowledge-grid">
        {TEMAS.map((tema) => {
          const Icon = tema.icon;
          return (
            <article className="card knowledge-card" key={tema.titulo}>
              <span className="knowledge-icon">
                <Icon size={20} />
              </span>
              <h2>{tema.titulo}</h2>
              <p className="muted">{tema.descripcion}</p>
              <span className="knowledge-soon">Contenido en preparación</span>
            </article>
          );
        })}
      </div>

      <div className="card knowledge-note">
        <h2>Biblioteca en crecimiento</h2>
        <p className="muted">
          Próximamente encontrarás artículos, casos prácticos y guías paso a paso para aplicar
          estos conceptos a tus portafolios.
        </p>
      </div>
    </div>
  );
}
