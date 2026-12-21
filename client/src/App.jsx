import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import LoginView from './views/LoginView.jsx';
import RegistroView from './views/RegistroView.jsx';

const DashboardView = lazy(() => import('./views/DashboardView.jsx'));
const PortafoliosView = lazy(() => import('./views/PortafoliosView.jsx'));
const NoticiasView = lazy(() => import('./views/NoticiasView.jsx'));
const CalendarView = lazy(() => import('./views/CalendarView.jsx'));
const MercadoView = lazy(() => import('./views/MercadoView.jsx'));
const ConocimientoView = lazy(() => import('./views/ConocimientoView.jsx'));
const DeclaritoIAView = lazy(() => import('./views/DeclaritoIAView.jsx'));
const PlantillasView = lazy(() => import('./views/PlantillasView.jsx'));
const PerfilView = lazy(() => import('./views/PerfilView.jsx'));

const PROTECTED = [
  'dashboard',
  'portafolios',
  'noticias',
  'calendar',
  'mercado',
  'conocimiento',
  'declarito-ia',
  'plantillas',
  'perfil',
];

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}

export default function App() {
  const { user, loading } = useAuth();
  const fullRoute = useHashRoute();
  const route = fullRoute.split('/')[0] || 'dashboard';
  const param = fullRoute.includes('/') ? fullRoute.slice(fullRoute.indexOf('/') + 1) : '';

  useEffect(() => {
    if (loading) return;
    if (!user && PROTECTED.includes(route)) {
      window.location.hash = '#/login';
    }
    if (user && (route === 'login' || route === 'registro')) {
      window.location.hash = '#/dashboard';
    }
  }, [user, loading, route]);

  if (loading) {
    return <div className="app-loading">Cargando…</div>;
  }

  if (!user) {
    return route === 'registro' ? <RegistroView /> : <LoginView />;
  }

  let content;
  switch (route) {
    case 'portafolios':
      content = <PortafoliosView portfolioId={param} />;
      break;
    case 'noticias':
      content = <NoticiasView />;
      break;
    case 'calendar':
      content = <CalendarView />;
      break;
    case 'mercado':
      content = <MercadoView />;
      break;
    case 'conocimiento':
      content = <ConocimientoView />;
      break;
    case 'declarito-ia':
      content = <DeclaritoIAView />;
      break;
    case 'plantillas':
      content = <PlantillasView />;
      break;
    case 'perfil':
      content = <PerfilView />;
      break;
    case 'dashboard':
    default:
      content = <DashboardView />;
  }

  return (
    <Layout route={route}>
      <Suspense fallback={<div className="card">Cargando…</div>}>{content}</Suspense>
    </Layout>
  );
}
