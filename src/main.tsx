import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Auto-purga compulsória de logs mockados/seeds de flashcards em localStorage (v3.0.0)
try {
  const PURGE_KEY = 'superflash_purge_v3_0_0';
  if (typeof window !== 'undefined' && !localStorage.getItem(PURGE_KEY)) {
    localStorage.removeItem('superflash_inventory');
    ['superestrategico_historico', 'tcu_historico'].forEach(key => {
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            const cleaned = list.filter((l: any) => {
              if (!l) return false;
              if (l.tipo === 'Flashcards') {
                const idStr = String(l.id || '');
                if (idStr.startsWith('log_sim_') || idStr.startsWith('sim_seeder_')) return false;
                const isNative = l.origem === 'superflash' || (l as any).source === 'superflash_tcu_android' || idStr.startsWith('superflash_');
                return isNative;
              }
              return true;
            });
            localStorage.setItem(key, JSON.stringify(cleaned));
          }
        } catch {}
      }
    });
    localStorage.setItem(PURGE_KEY, 'done');
  }
} catch {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
