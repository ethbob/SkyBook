import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getAirports } from './api';

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });

export default function SearchForm({ params = new URLSearchParams() }: { params?: URLSearchParams }) {
  const navigate = useNavigate();
  const airports = useQuery({ queryKey: ['airports'], queryFn: getAirports });
  const [from, setFrom] = useState(params.get('from') ?? '');
  const [to, setTo] = useState(params.get('to') ?? '');
  const [date, setDate] = useState(params.get('date') ?? dateFormat.format(new Date()));
  const [passengers, setPassengers] = useState(params.get('passengers') ?? '1');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(`/flights?${new URLSearchParams({ from, to, date, passengers })}`);
  }

  return (
    <form className="search-form" onSubmit={submit}>
      <div className="search-fields">
        <label>Откуда
          <select required value={from} onChange={(event) => setFrom(event.target.value)}>
            <option value="">Аэропорт вылета</option>
            {airports.data?.map((airport) => <option key={airport.id} value={airport.airportCode}>{airport.city} ({airport.airportCode})</option>)}
          </select>
        </label>
        <label>Куда
          <select required value={to} onChange={(event) => setTo(event.target.value)}>
            <option value="">Аэропорт прилёта</option>
            {airports.data?.map((airport) => <option key={airport.id} value={airport.airportCode} disabled={airport.airportCode === from}>{airport.city} ({airport.airportCode})</option>)}
          </select>
        </label>
        <label>Дата вылета<input required type="date" min={dateFormat.format(new Date())} value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label>Пассажиры<select value={passengers} onChange={(event) => setPassengers(event.target.value)}>
          {Array.from({ length: 9 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
        </select></label>
      </div>
      {airports.isPending && <p>Загружаем аэропорты…</p>}
      {airports.isError && <p className="form-error" role="alert">Не удалось загрузить аэропорты. <button type="button" className="secondary-button" onClick={() => airports.refetch()}>Повторить</button></p>}
      {from && from === to && <p className="field-error">Выберите разные аэропорты.</p>}
      <button disabled={!airports.data?.length || from === to}>Найти рейсы</button>
    </form>
  );
}
