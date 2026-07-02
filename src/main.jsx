import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ArochaProvider } from './context/ArochaContext';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ArochaProvider>
      <App />
    </ArochaProvider>
  </React.StrictMode>,
);
