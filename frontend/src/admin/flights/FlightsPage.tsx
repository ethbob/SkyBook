import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { getCatalog } from '../api';
import { deleteFlight, flightStatusLabels, getFlights, saveFlight, updateFlightStatus, type Flight, type FlightStatus } from './api';
import FlightForm, { createFlightEditor, flightChanges, type FlightEditor } from './FlightForm';

const columns = [
  { key: 'flightNumber', label: 'Рейс' },
  { key: 'route', label: 'Маршрут' },
  { key: 'departureTime', label: 'Вылет' },
  { key: 'arrivalTime', label: 'Прилёт' },
  { key: 'aircraft', label: 'Самолёт' },
  { key: 'price', label: 'Цена (USD)' },
  { key: 'seats', label: 'Места' },
  { key: 'status', label: 'Статус' },
] as const;

type SortKey = typeof columns[number]['key'];
const flightQueryKey = ['admin', 'flights'] as const;
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk' });
const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const pageSize = 25;

function sortValue(flight: Flight, key: SortKey) {
  return {
    flightNumber: flight.flightNumber,
    route: `${flight.departureAirport.airportCode} ${flight.arrivalAirport.airportCode}`,
    departureTime: Date.parse(flight.departureTime),
    arrivalTime: Date.parse(flight.arrivalTime),
    aircraft: flight.aircraft.registrationNumber,
    price: Number(flight.basePrice),
    seats: flight._count.seats,
    status: flightStatusLabels[flight.status],
  }[key];
}

export default function FlightsPage() {
  const queryClient = useQueryClient();
  const flights = useQuery({ queryKey: flightQueryKey, queryFn: getFlights, retry: false });
  const airports = useQuery({ queryKey: ['admin', 'airports'], queryFn: () => getCatalog('airports'), retry: false });
  const aircrafts = useQuery({ queryKey: ['admin', 'aircrafts'], queryFn: () => getCatalog('aircrafts'), retry: false });
  const [editor, setEditor] = useState<FlightEditor | null>(null);
  const [deleting, setDeleting] = useState<Flight | null>(null);
  const [search, setSearch] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>('departureTime');
  const [ascending, setAscending] = useState(true);

  const save = useMutation({
    mutationFn: (current: FlightEditor) => saveFlight(current.id, flightChanges(current)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: flightQueryKey });
      setEditor(null);
    },
  });
  const remove = useMutation({
    mutationFn: deleteFlight,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: flightQueryKey });
      setDeleting(null);
    },
  });
  const statusChange = useMutation({
    mutationFn: ({ id, status }: { id: number; status: FlightStatus }) => updateFlightStatus(id, status),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: flightQueryKey }),
  });

  function openEditor(flight?: Flight) {
    save.reset();
    remove.reset();
    statusChange.reset();
    setDeleting(null);
    setEditor(createFlightEditor(flight));
  }

  function submitEditor() {
    if (!editor) return;
    if (editor.original && Object.entries(editor.values).every(([key, value]) => editor.original?.[key as keyof FlightEditor['values']] === value)) {
      setEditor(null);
      return;
    }
    save.mutate(editor);
  }

  function changeSort(key: SortKey) {
    setPage(1);
    if (key === sortKey) setAscending(!ascending);
    else {
      setSortKey(key);
      setAscending(true);
    }
  }

  const term = search.trim().toLocaleLowerCase('ru');
  const items = (flights.data ?? []).filter((flight) =>
    (!departureDate || dayFormatter.format(new Date(flight.departureTime)) === departureDate) && [
    flight.flightNumber, flight.departureAirport.airportCode, flight.arrivalAirport.airportCode,
    flight.departureAirport.city, flight.arrivalAirport.city, flight.aircraft.registrationNumber,
    flight.aircraft.model, flightStatusLabels[flight.status],
  ].some((value) => value.toLocaleLowerCase('ru').includes(term))).sort((a, b) => {
    const left = sortValue(a, sortKey);
    const right = sortValue(b, sortKey);
    const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'ru');
    return ascending ? comparison : -comparison;
  });

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const catalogsReady = airports.isSuccess && aircrafts.isSuccess;
  const canCreate = catalogsReady && airports.data.length >= 2 && aircrafts.data.length >= 1;
  const busy = save.isPending || remove.isPending || statusChange.isPending;
  const controlsDisabled = busy || editor !== null || deleting !== null;

  return (
    <section className="catalog-page">
      <div className="catalog-heading">
        <h1>Рейсы</h1>
        <button onClick={() => openEditor()} disabled={!canCreate || controlsDisabled}>Добавить рейс</button>
      </div>
      {(airports.isError || aircrafts.isError) ? (
        <div className="catalog-form">
          <p className="form-error" role="alert">Не удалось загрузить аэропорты или самолёты.</p>
          <button onClick={() => { airports.refetch(); aircrafts.refetch(); }}>Повторить попытку</button>
        </div>
      ) : catalogsReady && !canCreate && (
        <p className="catalog-empty">Для создания рейса добавьте как минимум два <Link to="/admin/airports">аэропорта</Link> и один <Link to="/admin/aircrafts">самолёт</Link>.</p>
      )}

      {editor && catalogsReady && (
        <FlightForm editor={editor} airports={airports.data} aircrafts={aircrafts.data} saving={save.isPending} error={save.error}
          onChange={(field, value) => setEditor((current) => current && ({ ...current, values: { ...current.values, [field]: value } }))}
          onSubmit={submitEditor} onCancel={() => { setEditor(null); save.reset(); }} />
      )}

      {deleting && (
        <section className="catalog-form" role="alertdialog" aria-labelledby="delete-flight-title">
          <h2 id="delete-flight-title">Удалить рейс {deleting.flightNumber}?</h2>
          <p>Свободные места рейса также будут удалены.</p>
          {remove.error && <p className="form-error" role="alert">{remove.error instanceof ApiError ? remove.error.message : 'Не удалось удалить рейс'}</p>}
          <div className="catalog-actions">
            <button className="danger-button" onClick={() => remove.mutate(deleting.id)} disabled={remove.isPending}>Подтвердить удаление</button>
            <button className="secondary-button" onClick={() => { setDeleting(null); remove.reset(); }} disabled={remove.isPending}>Отмена</button>
          </div>
        </section>
      )}
      {statusChange.error && <p className="form-error" role="alert">{statusChange.error instanceof ApiError ? statusChange.error.message : 'Не удалось изменить статус рейса'}</p>}

      <label className="catalog-search">
        Поиск рейса
        <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Номер, маршрут, самолёт или статус" />
      </label>
      <label className="catalog-search">
        Дата вылета (по Минску)
        <input type="date" value={departureDate} onChange={(event) => { setDepartureDate(event.target.value); setPage(1); }} />
      </label>
      {flights.isPending ? <p>Загружаем рейсы…</p> : flights.isError ? (
        <div className="catalog-form">
          <p className="form-error" role="alert">{flights.error instanceof ApiError ? flights.error.message : 'Не удалось загрузить рейсы'}</p>
          <button onClick={() => flights.refetch()}>Повторить попытку</button>
        </div>
      ) : items.length === 0 ? (
        <p className="catalog-empty">{term || departureDate ? 'По запросу ничего не найдено' : 'Рейсы пока не созданы'}</p>
      ) : (
        <>
        <p>Найдено рейсов: {items.length}</p>
        <div className="catalog-table-wrap">
          <table className="catalog-table flights-table" aria-label="Рейсы">
            <thead><tr>
              {columns.map(({ key, label }) => <th key={key} scope="col" aria-sort={sortKey === key ? (ascending ? 'ascending' : 'descending') : undefined}>
                <button className="sort-button" onClick={() => changeSort(key)}>{label} {sortKey === key ? (ascending ? '↑' : '↓') : ''}</button>
              </th>)}
              <th scope="col">Действия</th>
            </tr></thead>
            <tbody>{visibleItems.map((flight) => <tr key={flight.id}>
              <td>{flight.flightNumber}</td>
              <td>{flight.departureAirport.airportCode} → {flight.arrivalAirport.airportCode}
                <small className="flight-meta">{flight.departureAirport.city} – {flight.arrivalAirport.city}</small>
              </td>
              <td>{dateFormatter.format(new Date(flight.departureTime))}</td>
              <td>{dateFormatter.format(new Date(flight.arrivalTime))}</td>
              <td>{flight.aircraft.model}<small className="flight-meta">{flight.aircraft.registrationNumber}</small></td>
              <td>{Number(flight.basePrice).toFixed(2)}</td>
              <td>{flight._count.seats}</td>
              <td><select className="flight-status" aria-label={`Статус рейса ${flight.flightNumber}`} value={flight.status} disabled={controlsDisabled} onChange={(event) => statusChange.mutate({ id: flight.id, status: event.target.value as FlightStatus })}>
                {Object.entries(flightStatusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
              </select></td>
              <td><div className="catalog-actions">
                <button className="secondary-button" onClick={() => openEditor(flight)} disabled={controlsDisabled || !catalogsReady}>Изменить</button>
                <button className="delete-button" onClick={() => { remove.reset(); statusChange.reset(); setDeleting(flight); }} disabled={controlsDisabled}>Удалить</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {pageCount > 1 && <div className="booking-pagination">
          <button type="button" className="secondary-button" disabled={currentPage === 1 || controlsDisabled} onClick={() => setPage(currentPage - 1)}>Назад</button>
          <span>Страница {currentPage} из {pageCount}</span>
          <button type="button" className="secondary-button" disabled={currentPage === pageCount || controlsDisabled} onClick={() => setPage(currentPage + 1)}>Далее</button>
        </div>}
        </>
      )}
    </section>
  );
}
