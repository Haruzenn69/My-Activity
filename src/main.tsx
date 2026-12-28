import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'material/styles';
import 'material/themes/expressive';
import '@fontsource-variable/roboto-flex';
import '@fontsource/material-symbols-rounded/400.css';
import '@fontsource/material-symbols-rounded/500.css';
import './app.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
