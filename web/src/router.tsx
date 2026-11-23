import { createBrowserRouter } from 'react-router';
import { RootError } from './app/RootError';
import { RootLayout } from './app/RootLayout';
import { HomePage } from './pages/HomePage';
import { LanguagePage } from './pages/LanguagePage';
import { NotFoundPage } from './pages/NotFoundPage';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    ErrorBoundary: RootError,
    children: [
      { index: true, Component: HomePage },
      { path: 'language', Component: LanguagePage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
