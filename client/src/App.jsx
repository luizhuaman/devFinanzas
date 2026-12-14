import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import LoginView from './views/LoginView.jsx';
import RegistroView from './views/RegistroView.jsx';

const DashboardView = lazy(() => import('./views/DashboardView.jsx'));
const PortafoliosView = lazy(() => import('./views/PortafoliosView.jsx'));
const TransaccionesView = lazy(() => import('./views/TransaccionesView.jsx'));
const PerfilView = lazy(() => import('./views/PerfilView.jsx'));

const PROTECTED = ['dashboard', 'portafolios', 'transacciones', 'perfil'];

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
  const route = useHashRoute();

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
      content = <PortafoliosView />;
      break;
    case 'transacciones':
      content = <TransaccionesView />;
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
