import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const register = () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // PWA offline caching is a progressive enhancement — ignore failures
        // (e.g. Safari private browsing or blocked storage).
      });
    };
    register();
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
