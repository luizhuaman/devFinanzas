import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Newspaper,
  Sparkles,
  TrendingUp,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const NAV = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'portafolios', label: 'Portafolios', icon: Wallet },
  { key: 'noticias', label: 'Noticias', icon: Newspaper },
  { key: 'calendar', label: 'Calendar', icon: CalendarDays },
  { key: 'mercado', label: 'Mercado', icon: TrendingUp },
  { key: 'conocimiento', label: 'Conocimiento', icon: BookOpen },
  { key: 'declarito-ia', label: 'Declarito IA', icon: Sparkles },
  { key: 'plantillas', label: 'Plantillas', icon: FileText },
  { key: 'perfil', label: 'Perfil', icon: User },
];

export default function Layout({ route, children }) {
  const { logout } = useAuth();
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem('df_sidebar') === 'collapsed'
  );

  useEffect(() => {
    window.localStorage.setItem('df_sidebar', collapsed ? 'collapsed' : 'expanded');
  }, [collapsed]);

  const go = (key) => {
    window.location.hash = `#/${key}`;
  };

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="brand">
            Dev<span>Finanzas</span>
          </div>
          <div className="brand-mini">
            D<span>F</span>
          </div>
          <button
            type="button"
            className="collapse-btn"
            onClick={() => setCollapsed((current) => !current)}
            aria-label={collapsed ? 'Expandir menu' : 'Ocultar menu'}
            title={collapsed ? 'Expandir menu' : 'Ocultar menu'}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav>
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className={`nav-item ${route === item.key ? 'active' : ''}`}
                onClick={() => go(item.key)}
                title={item.label}
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button className="logout" onClick={logout} title="Salir">
          <LogOut size={18} /> <span>Salir</span>
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="brand-mobile">
            Dev<span>Finanzas</span>
          </div>
          <ThemeToggle />
        </header>
        <main className={`content ${route === 'mercado' ? 'content-wide' : ''}`.trim()}>
          {children}
        </main>
      </div>

      <nav className="bottom-nav">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              className={`bottom-item ${route === item.key ? 'active' : ''}`}
              onClick={() => go(item.key)}
            >
              <Icon size={22} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
