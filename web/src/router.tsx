import { BusinessPage } from './pages/business/BusinessPage';
import { DonatePage } from './pages/market/DonatePage';
import { RecipesPage } from './pages/market/RecipesPage';
import { ClaimPage } from './pages/market/ClaimPage';
import { BusinessProfilePage } from './pages/business/BusinessProfilePage';
import { createBrowserRouter } from 'react-router';
import { RootError } from './app/RootError';
import { RootLayout } from './app/RootLayout';
import { HomePage } from './pages/HomePage';
import { LanguagePage } from './pages/LanguagePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { AdminPage } from './pages/admin/AdminPage';
import { DashboardPage } from './pages/market/DashboardPage';
import { DiscoverPage } from './pages/market/DiscoverPage';
import { ListingPage } from './pages/market/ListingPage';
import { OrdersPage } from './pages/market/OrdersPage';
import { PostPage } from './pages/market/PostPage';
import { PricingPage } from './pages/market/PricingPage';
import { SupportPage } from './pages/market/SupportPage';
import { AccountPage } from './pages/auth/AccountPage';
import { GetVerifiedPage } from './pages/auth/GetVerifiedPage';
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
      { path: 'get-verified', Component: GetVerifiedPage },
      { path: 'admin', Component: AdminPage },
      { path: 'discover', Component: DiscoverPage },
      { path: 'listing/:id', Component: ListingPage },
      { path: 'b/:id', Component: BusinessPage },
      { path: 'business/profile', Component: BusinessProfilePage },
      { path: 'post', Component: PostPage },
      { path: 'donate', Component: DonatePage },
      { path: 'recipes', Component: RecipesPage },
      { path: 'orders', Component: OrdersPage },
      { path: 'orders/:id', Component: ClaimPage },
      { path: 'dashboard', Component: DashboardPage },
      { path: 'support', Component: SupportPage },
      { path: 'pricing', Component: PricingPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
