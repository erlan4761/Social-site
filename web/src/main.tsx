import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initTheme } from './theme';
import { captureInstallPrompt, registerServiceWorker } from './pwa';
import { bootDemo } from './demo/mockApi';
import { watchErrors } from './errorReport';
// Шрифты — свои, а не с Google: чужой сервер не узнаёт, кто открыл страницу.
import '@fontsource-variable/golos-text/wght.css';
import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/literata/opsz-italic.css';
import './styles.css';

// Inline-скрипт в index.html уже поставил data-theme до первой отрисовки;
// здесь тот же выбор подтверждается и заводится слежение за системной темой
// для режима «как в системе».
initTheme();

// Установка на экран «Домой» и пуш-уведомления (pwa.ts, public/sw.js).
captureInstallPrompt();
registerServiceWorker();

// Сломался экран — сервер узнаёт об этом сам (errorReport.ts).
watchErrors();

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

// Витрина сначала поднимает сохранённое состояние: экран не должен успеть
// спросить «кто я» у пустой базы.
if (import.meta.env.VITE_DEMO === '1') void bootDemo().then(render);
else render();
