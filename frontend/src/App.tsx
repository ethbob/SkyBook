import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { logout } from './auth/api';
import { currentUserKey, useCurrentUser } from './auth/useCurrentUser';
import AuthPage from './pages/AuthPage';
import AccountPage from './pages/AccountPage';

function Layout() {
  const currentUser = useCurrentUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: currentUserKey });
      queryClient.setQueryData(currentUserKey, null);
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
        <Outlet />
      </main>
    </>
  );
}

function HomePage() {
  const user = useCurrentUser();
  return (
    <section className="home-page">
      <h1>SkyBook</h1>
      <p>Бронирование рейсов и услуг авиакомпании</p>
      {user.data ? <Link className="primary-link" to="/account">Личный кабинет</Link> : <Link className="primary-link" to="/login">Войти в аккаунт</Link>}
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<AuthPage key="login" mode="login" />} />
        <Route path="register" element={<AuthPage key="register" mode="register" />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
