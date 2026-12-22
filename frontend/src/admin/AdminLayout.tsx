import { Link, Navigate, NavLink, Outlet } from 'react-router-dom';
import { useCurrentUser } from '../auth/useCurrentUser';
import { catalogs } from './catalogs';

export default function AdminLayout() {
  const currentUser = useCurrentUser();

  if (currentUser.isPending) return <p>Проверяем права доступа…</p>;
  if (currentUser.isError) {
    return (
      <section>
        <p role="alert">Не удалось проверить права доступа.</p>
        <button onClick={() => currentUser.refetch()}>Повторить попытку</button>
      </section>
    );
  }
  if (!currentUser.data) return <Navigate to="/login" replace />;
  if (currentUser.data.role !== 'ADMIN') {
    return (
      <section>
        <h1>Недостаточно прав доступа</h1>
        <Link to="/account">Вернуться в личный кабинет</Link>
      </section>
    );
  }

  return (
    <div className="admin-layout">
      <aside className="admin-navigation" aria-label="Разделы административной панели">
        <h2>Управление</h2>
        <nav>
          <NavLink to="/admin/flights">Рейсы</NavLink>
          <NavLink to="/admin/bookings">Бронирования</NavLink>
          {Object.entries(catalogs).map(([resource, config]) => (
            <NavLink key={resource} to={`/admin/${resource}`}>{config.title}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="admin-content"><Outlet /></div>
    </div>
  );
}
