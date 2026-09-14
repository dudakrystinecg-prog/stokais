import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

import './styles/tema.css'; // tokens: sempre o primeiro
import './styles/global.css';
import './styles/layout.css';
import './styles/componentes.css';
import './styles/landing.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
