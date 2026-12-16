import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts';
import './styles/app.css';
import './styles/list.css';
import './styles/site.css';
import './styles/pro.css';
import './styles/acct.css';
import './styles/auth.css';
import './styles/msg.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
