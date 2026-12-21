import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../auth/useCurrentUser';

export default function AccountPage() {
  const currentUser = useCurrentUser();

  if (currentUser.isPending) return <p>Проверяем сессию…</p>;
  if (currentUser.isError) {
    return (
      <section>
        <p role="alert">Не удалось получить данные аккаунта.</p>
        <button onClick={() => currentUser.refetch()}>Повторить попытку</button>
      </section>
    );
  }
  if (!currentUser.data) return <Navigate to="/login" replace />;

  const user = currentUser.data;
  return (
    <section className="account-card">
      <h1>Личный кабинет</h1>
      <dl>
        <dt>Имя и фамилия</dt>
        <dd>{user.firstName} {user.lastName}</dd>
        <dt>Электронная почта</dt>
        <dd>{user.email}</dd>
        <dt>Роль</dt>
        <dd>{user.role === 'ADMIN' ? 'Администратор' : 'Пассажир'}</dd>
      </dl>
    </section>
  );
}
