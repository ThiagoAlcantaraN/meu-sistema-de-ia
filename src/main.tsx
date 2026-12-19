import {createRoot} from 'react-dom/client';
import App from './app/App.tsx';
import { ConfirmProvider } from './shared/components/ConfirmDialog';
import { StudyProvider } from './modules/study/StudyAccess';
import { initTelemetry } from './shared/telemetry/telemetry';
import './index.css';

initTelemetry();

createRoot(document.getElementById('root')!).render(
  <ConfirmProvider>
    <StudyProvider>
      <App />
    </StudyProvider>
  </ConfirmProvider>
);
