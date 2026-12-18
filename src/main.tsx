import {createRoot} from 'react-dom/client';
import App from './app/App.tsx';
import { ConfirmProvider } from './shared/components/ConfirmDialog';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ConfirmProvider>
    <App />
  </ConfirmProvider>
);
