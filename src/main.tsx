import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { emitGmpQuotaExceeded } from './utils/quota.ts';

// Tier 1 Google Maps Platform quota & auth failure listener (registered before React mount)
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  emitGmpQuotaExceeded();
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    emitGmpQuotaExceeded();
  }
};

createRoot(document.getElementById('root')!).render(<App />);
