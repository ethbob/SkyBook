import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { bookingStatusLabels, priceFormatter } from '../../bookings/api';
import { adminDateFormatter, getAdminBookings, paymentStatus } from './api';

export default function BookingsPage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const bookings = useQuery({
    queryKey: ['admin', 'bookings', query], queryFn: ({ signal }) => getAdminBookings(query, signal), retry: false,
    refetchInterval: 10000,
  });
  const data = bookings.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of ['search', 'status', 'sort']) {
      const value = String(form.get(key) ?? '').trim();
      if (value) next.set(key, value);
    }
    setParams(next);
  }

  function changePage(page: number) {
    const next = new URLSearchParams(params);
    if (page === 1) next.delete('page');
    else next.set('page', String(page));
    setParams(next);
  }

  return <section className="catalog-page">
    <div className="catalog-heading"><h1>Бронирования</h1><button className="secondary-button" disabled={bookings.isFetching} onClick={() => bookings.refetch()}>Обновить</button></div>
    <form className="catalog-form" onSubmit={applyFilters} key={query}>
      <div className="catalog-fields admin-booking-filters">
        <label>Поиск<input type="search" name="search" defaultValue={params.get('search') ?? ''} maxLength={120} placeholder="Код, email, имя пассажира или рейс" /></label>
        <label>Статус<select name="status" defaultValue={params.get('status') ?? ''}>
          <option value="">Все статусы</option>
          {Object.entries(bookingStatusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
        </select></label>
        <label>Сортировка<select name="sort" defaultValue={params.get('sort') ?? 'newest'}>
          <option value="newest">Сначала новые</option><option value="oldest">Сначала старые</option>
          <option value="price-asc">По возрастанию цены</option><option value="price-desc">По убыванию цены</option>
        </select></label>
      </div>
      <div className="catalog-actions"><button type="submit">Найти</button><button type="button" className="secondary-button" onClick={(event) => { event.currentTarget.form?.reset(); setParams({}); }}>Сбросить</button></div>
    </form>
    {bookings.isPending ? <p role="status">Загружаем бронирования…</p> : bookings.isError ? <div className="catalog-form">
      <p className="form-error" role="alert">{bookings.error instanceof ApiError ? bookings.error.message : 'Не удалось загрузить бронирования'}</p><button onClick={() => bookings.refetch()}>Повторить попытку</button>
    </div> : data && <>
      <p>Найдено бронирований: {data.total}</p>
      {data.items.length === 0 ? <p className="catalog-empty">Бронирования не найдены.</p> : <div className="catalog-table-wrap">
        <table className="catalog-table admin-booking-table" aria-label="Бронирования">
          <thead><tr><th scope="col">Код / дата</th><th scope="col">Заказчик</th><th scope="col">Рейс</th><th scope="col">Пассажиры</th><th scope="col">Сумма</th><th scope="col">Статус заказа</th><th scope="col">Оплата</th><th scope="col">Детали</th></tr></thead>
          <tbody>{data.items.map((item) => <tr key={item.id}>
            <td><strong>{item.bookingCode}</strong><small className="flight-meta">{adminDateFormatter.format(new Date(item.createdAt))}</small></td>
            <td>{item.user ? `${item.user.firstName} ${item.user.lastName}` : 'Гость'}<small className="flight-meta">{item.user?.email ?? item.guestEmail ?? '—'}</small></td>
            <td>{item.flight.flightNumber}<small className="flight-meta">{item.flight.departureAirport.airportCode} → {item.flight.arrivalAirport.airportCode}</small></td>
            <td>{item._count.passengers}</td><td>{priceFormatter.format(Number(item.totalPrice))}</td>
            <td>{bookingStatusLabels[item.status]}</td><td>{paymentStatus(item)}</td>
            <td><Link to={`/admin/bookings/${item.id}${query ? `?${query}` : ''}`}>Открыть</Link></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {(pageCount > 1 || data.page > 1) && <nav className="booking-pagination" aria-label="Страницы бронирований">
        <button className="secondary-button" disabled={data.page <= 1} onClick={() => changePage(data.page - 1)}>Назад</button>
        <span>Страница {data.page} из {pageCount}</span>
        <button className="secondary-button" disabled={data.page >= pageCount} onClick={() => changePage(data.page + 1)}>Вперёд</button>
        {data.page > pageCount && <button className="secondary-button" onClick={() => changePage(1)}>Первая страница</button>}
      </nav>}
    </>}
  </section>;
}
