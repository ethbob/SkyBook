import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { logout } from './auth/api';
import { currentUserKey, useCurrentUser } from './auth/useCurrentUser';
import AuthPage from './pages/AuthPage';
import AccountPage from './pages/AccountPage';
import AdminLayout from './admin/AdminLayout';
import CatalogPage from './admin/CatalogPage';
import FlightsPage from './admin/flights/FlightsPage';
import BookingsPage from './admin/bookings/BookingsPage';
import BookingDetailsPage from './admin/bookings/BookingDetailsPage';
import SearchPage from './flights/SearchPage';
import SearchForm from './flights/SearchForm';
import FlightPage from './flights/FlightPage';
import CheckoutPage from './bookings/CheckoutPage';
import BookingPage, { GuestBookingPage } from './bookings/BookingPage';
import NotificationsPage, { useNotifications } from './notifications/Notifications';
import { useRealtime } from './notifications/useRealtime';
import SavedPassengersPage from './passengers/SavedPassengersPage';

function Layout() {
  const currentUser = useCurrentUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const flightId = Number(location.pathname.match(/^\/flights\/(\d+)(?:\/booking)?$/)?.[1]) || undefined;
  const userId = currentUser.data?.id;
  const notifications = useNotifications(userId);
  useRealtime(userId, flightId);
  const unreadCount = notifications.data?.unreadCount ?? 0;
  const latestUnread = notifications.data?.items.find((item) => !item.isRead);
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: currentUserKey });
      await queryClient.cancelQueries({ queryKey: ['admin'] });
      await queryClient.cancelQueries({ queryKey: ['bookings'] });
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      await queryClient.cancelQueries({ queryKey: ['saved-passengers'] });
      queryClient.setQueryData(currentUserKey, null);
      queryClient.removeQueries({ queryKey: ['admin'] });
      queryClient.removeQueries({ queryKey: ['bookings'] });
      queryClient.removeQueries({ queryKey: ['notifications'] });
      queryClient.removeQueries({ queryKey: ['saved-passengers'] });
      navigate('/', { replace: true });
    },
  });

  return (
    <>
      <header className="site-header">
        <nav className="navigation" aria-label="Главная навигация">
          <Link className="brand" to="/">SkyBook</Link>
          <div className="navigation-actions">
            {currentUser.data ? (
              <>
                <Link to="/account">Личный кабинет</Link>
                <Link to="/account/notifications">Уведомления{unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}</Link>
                {currentUser.data.role === 'ADMIN' && <Link to="/admin">Админ-панель</Link>}
                <button className="secondary-button" onClick={() => logoutMutation.mutate()} disabled={logoutMutation.isPending}>
                  {logoutMutation.isPending ? 'Выходим…' : 'Выйти'}
                </button>
              </>
            ) : !currentUser.isPending && (
              <>
                <Link to="/login">Войти</Link>
                <Link to="/register">Регистрация</Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <main className="page">
        {logoutMutation.isError && <p className="form-error" role="alert">Не удалось выйти из аккаунта. Попробуйте ещё раз.</p>}
        <div aria-live="polite">{currentUser.data && latestUnread && location.pathname !== '/account/notifications' && <div className="notification-banner"><span>{latestUnread.message}</span><Link to="/account/notifications">Все уведомления →</Link></div>}</div>
        <Outlet />
      </main>
    </>
  );
}

function HomePage() {
  return (
    <section className="home-page">
      <h1>SkyBook</h1>
      <p>Бронирование рейсов и услуг авиакомпании</p>
      <SearchForm />
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="flights" element={<SearchPage />} />
        <Route path="flights/:id" element={<FlightPage />} />
        <Route path="flights/:id/booking" element={<CheckoutPage />} />
        <Route path="login" element={<AuthPage key="login" mode="login" />} />
        <Route path="register" element={<AuthPage key="register" mode="register" />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="account/bookings/:id" element={<BookingPage />} />
        <Route path="account/notifications" element={<NotificationsPage />} />
        <Route path="account/passengers" element={<SavedPassengersPage />} />
        <Route path="guest-bookings/:id" element={<GuestBookingPage />} />
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="flights" replace />} />
          <Route path="flights" element={<FlightsPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:id" element={<BookingDetailsPage />} />
          <Route path="airports" element={<CatalogPage key="airports" resource="airports" />} />
          <Route path="aircrafts" element={<CatalogPage key="aircrafts" resource="aircrafts" />} />
          <Route path="tariffs" element={<CatalogPage key="tariffs" resource="tariffs" />} />
          <Route path="services" element={<CatalogPage key="services" resource="services" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
