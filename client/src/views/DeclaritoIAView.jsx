import { Bot, LineChart, ShieldCheck, Sparkles } from 'lucide-react';

const CARACTERISTICAS = [
  {
    icon: LineChart,
    titulo: 'Análisis de portafolio',
    descripcion: 'Resume tu exposición por moneda, sector y activo.',
  },
  {
    icon: ShieldCheck,
    titulo: 'Alertas y seguimiento',
    descripcion: 'Pregunta por eventos, resultados y cambios relevantes.',
  },
  {
    icon: Bot,
    titulo: 'Lenguaje natural',
    descripcion: 'Consulta tus inversiones como si conversaras con un analista.',
  },
];

export default function DeclaritoIAView() {
  return (
    <div className="stack ai-view">
      <div>
        <h1>Declarito IA</h1>
        <p className="muted">Tu asistente financiero inteligente dentro de DevFinanzas.</p>
      </div>

      <section className="card ai-hero">
        <span className="ai-hero-icon">
          <Sparkles size={24} />
        </span>
        <div>
          <span className="ai-badge">Próximamente</span>
          <h2>Pregúntale a Declarito</h2>
          <p className="muted">
            Estamos preparando un asistente que podrá responder preguntas sobre tus portafolios,
            tus activos y el comportamiento del mercado usando tus propios datos.
          </p>
        </div>
      </section>

      <div className="ai-features">
        {CARACTERISTICAS.map((item) => {
          const Icon = item.icon;
          return (
            <article className="card ai-feature" key={item.titulo}>
              <span className="knowledge-icon">
                <Icon size={19} />
              </span>
              <h3>{item.titulo}</h3>
              <p className="muted">{item.descripcion}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
