import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/index';
import './app/app.css';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('index.html has no #root element');
}
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
