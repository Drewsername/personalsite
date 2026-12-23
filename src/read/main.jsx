import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/literata';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/geist';
import './read.css';
import { Read } from './Read.jsx';

const Stats = lazy(() => import('./Stats.jsx'));

const isStats = /^\/read\/stats\/?$/.test(window.location.pathname);
if (isStats) document.documentElement.dataset.theme = 'paper';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isStats ? <Suspense fallback={null}><Stats /></Suspense> : <Read />}
  </StrictMode>
);
