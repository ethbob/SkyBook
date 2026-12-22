import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCurrentUser } from '../auth/useCurrentUser';
import { getCountries } from '../bookings/api';
import { deletePassenger, emptyIdentity, getSavedPassengers, passengerIdentity, savePassenger, type SavedPassenger, type SavedPassengerInput } from './api';
import PassengerIdentityFields from './PassengerIdentityFields';

export default function SavedPassengersPage() {
  const user = useCurrentUser();
  if (user.isPending) return <p>Проверяем сессию…</p>;
  if (user.isError) return <p className="form-error" role="alert">Не удалось проверить сессию.</p>;
  if (!user.data) return <Navigate to="/login" replace />;
  return <PassengerList key={user.data.id} userId={user.data.id} />;
}

function PassengerList({ userId }: { userId: number }) {
  const queryClient = useQueryClient();
  const queryKey = ['saved-passengers', userId];
  const passengers = useQuery({ queryKey, queryFn: ({ signal }) => getSavedPassengers(signal) });
  const countries = useQuery({ queryKey: ['countries'], queryFn: getCountries, staleTime: Infinity });
  const [editor, setEditor] = useState<{ id: number | null; input: SavedPassengerInput } | null>(null);
  const [deleting, setDeleting] = useState<SavedPassenger | null>(null);
  const save = useMutation({ mutationFn: ({ id, input }: NonNullable<typeof editor>) => savePassenger(id, input), onSuccess: async () => {
    setEditor(null); await queryClient.invalidateQueries({ queryKey });
  } });
  const remove = useMutation({ mutationFn: deletePassenger, onSuccess: async () => { setDeleting(null); await queryClient.invalidateQueries({ queryKey }); } });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editor && !save.isPending) save.mutate(editor);
  }
  function edit(passenger?: SavedPassenger) {
    save.reset();
    setEditor(passenger ? { id: passenger.id, input: { ...passengerIdentity(passenger), label: passenger.label ?? '' } } : { id: null, input: { ...emptyIdentity, label: '' } });
  }

  return <section className="account-home">
    <Link to="/account">← Личный кабинет</Link>
    <div className="catalog-heading"><h1>Мои пассажиры</h1><button onClick={() => edit()} disabled={Boolean(editor) || Boolean(deleting)}>Добавить пассажира</button></div>
    <p>Сохраните свои данные и данные попутчиков для быстрого оформления билетов.</p>
    {editor && <form className="catalog-form" onSubmit={submit}>
      <h2>{editor.id === null ? 'Новый пассажир' : 'Редактирование пассажира'}</h2>
      <fieldset className="passenger-editor" disabled={save.isPending}>
        <div className="catalog-fields"><label>Подпись (необязательно)<input value={editor.input.label} maxLength={80} placeholder="Например, я, мама или сын" onChange={(event) => setEditor({ ...editor, input: { ...editor.input, label: event.target.value } })} /></label></div>
        {countries.data ? <PassengerIdentityFields value={editor.input} countries={countries.data} onChange={(update) => setEditor({ ...editor, input: { ...editor.input, ...update } })} /> : <p>{countries.isError ? <>Не удалось загрузить список стран. <button type="button" className="secondary-button" onClick={() => countries.refetch()}>Повторить</button></> : 'Загружаем страны…'}</p>}
      </fieldset>
      {save.isError && <p className="form-error" role="alert">{save.error instanceof ApiError ? save.error.message + '. ' + Object.values(save.error.fieldErrors).flat().join('. ') : 'Не удалось сохранить пассажира'}</p>}
      <div className="catalog-actions"><button disabled={save.isPending || !countries.data}>{save.isPending ? 'Сохраняем…' : 'Сохранить'}</button><button type="button" className="secondary-button" disabled={save.isPending} onClick={() => setEditor(null)}>Отмена</button></div>
    </form>}
    {deleting && <section className="catalog-form" role="alertdialog" aria-label="Удаление пассажира"><h2>Удалить {deleting.firstName} {deleting.lastName}?</h2>
      <p>Данные ранее оформленных бронирований сохранятся.</p>
      {remove.isError && <p className="form-error" role="alert">{remove.error instanceof ApiError ? remove.error.message : 'Не удалось удалить пассажира'}</p>}
      <div className="catalog-actions"><button className="danger-button" disabled={remove.isPending} onClick={() => remove.mutate(deleting.id)}>Удалить</button><button className="secondary-button" disabled={remove.isPending} onClick={() => setDeleting(null)}>Отмена</button></div>
    </section>}
    {passengers.isPending ? <p>Загружаем пассажиров…</p> : passengers.isError ? <p className="form-error" role="alert">Не удалось загрузить пассажиров. <button onClick={() => passengers.refetch()}>Повторить</button></p> : passengers.data.length === 0 ? <p className="catalog-empty">Пока нет сохранённых пассажиров.</p> : <div className="account-bookings">
      {passengers.data.map((passenger) => <article className="saved-passenger" key={passenger.id}>
        <div><strong>{passenger.firstName} {passenger.lastName}</strong>{passenger.label && <span> · {passenger.label}</span>}<p>Паспорт оканчивается на {passenger.passportNumber.slice(-4)}</p></div>
        <div className="catalog-actions"><button className="secondary-button" disabled={Boolean(editor) || Boolean(deleting)} onClick={() => edit(passenger)}>Изменить</button><button className="delete-button" disabled={Boolean(editor) || Boolean(deleting)} onClick={() => { remove.reset(); setDeleting(passenger); }}>Удалить</button></div>
      </article>)}
    </div>}
  </section>;
}
