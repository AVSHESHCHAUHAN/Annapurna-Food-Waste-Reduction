import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import './styles.css';
import { initI18n } from './i18n';
import { router } from './router';
import { ThemeProvider } from './theme/ThemeProvider';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element');
const root = createRoot(container);

// Translations are bundled, so this resolves at once; awaiting it means the
// first frame is already in the right language.
initI18n()
  .then(() => {
    root.render(
      <StrictMode>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    console.error('Annapurna failed to start', error);
  });
