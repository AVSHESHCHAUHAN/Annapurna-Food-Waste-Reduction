import { createBrowserRouter } from 'react-router';
import { RootError } from './app/RootError';
import { RootLayout } from './app/RootLayout';
import { HomePage } from './pages/HomePage';
import { LanguagePage } from './pages/LanguagePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { AccountPage } from './pages/auth/AccountPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LogInPage } from './pages/auth/LogInPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { SignUpPage } from './pages/auth/SignUpPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    ErrorBoundary: RootError,
    children: [
      { index: true, Component: HomePage },
      { path: 'language', Component: LanguagePage },
      { path: 'signup', Component: SignUpPage },
      { path: 'verify', Component: VerifyEmailPage },
      { path: 'login', Component: LogInPage },
      { path: 'forgot', Component: ForgotPasswordPage },
      { path: 'reset', Component: ResetPasswordPage },
      { path: 'account', Component: AccountPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
