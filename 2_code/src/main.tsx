import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MaintenanceGate } from './components/MaintenanceGate';
import { DialogHost } from './components/ui/dialogs';
import { isAppleApp, prepareAppleApp } from './utils/apple';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

function render() {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <MaintenanceGate>
          <App />
        </MaintenanceGate>
        <DialogHost />
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

if (isAppleApp()) void prepareAppleApp().finally(render);
else render();
