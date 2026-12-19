import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { initStorage } from './lib/storage.ts';
import './styles.css';

// Saved settings must be in place before the chart reads them.
initStorage().finally(() => createRoot(document.getElementById('root')!).render(<App />));
