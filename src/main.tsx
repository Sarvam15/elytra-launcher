import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SoundProvider } from '@/audio/SoundProvider';
import App from './App';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SoundProvider>
      <App />
    </SoundProvider>
  </StrictMode>
);
