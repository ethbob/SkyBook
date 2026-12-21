import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { deleteCatalogItem, getCatalog, saveCatalogItem, type CatalogInput, type CatalogItem } from './api';
import { catalogs, type CatalogField, type CatalogResource } from './catalogs';
import CatalogForm, { type CatalogEditor } from './CatalogForm';

function displayValue(item: CatalogItem, field: CatalogField) {
  const value = item[field.key];
  return field.kind === 'price' ? Number(value).toFixed(2) : String(value);
}

export default function CatalogPage({ resource }: { resource: CatalogResource }) {
  const config = catalogs[resource];
  const fields: readonly CatalogField[] = config.fields;
  const queryClient = useQueryClient();
  const queryKey = ['admin', resource] as const;
  const catalog = useQuery({ queryKey, queryFn: () => getCatalog(resource), retry: false });

  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string>(fields[0].key);
  const [ascending, setAscending] = useState(true);
  const [editor, setEditor] = useState<CatalogEditor | null>(null);
  const [deleting, setDeleting] = useState<CatalogItem | null>(null);

  const save = useMutation({
    mutationFn: (current: CatalogEditor) => {
      const input: CatalogInput = {};
      for (const field of fields) {
        const value = current.values[field.key];
        input[field.key] = field.kind === 'integer' ? Number(value) : value;
      }
      return saveCatalogItem(resource, current.id, input);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      setEditor(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => deleteCatalogItem(resource, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      setDeleting(null);
    },
  });

  function openEditor(item?: CatalogItem) {
    save.reset();
    remove.reset();
    setDeleting(null);
    setEditor({
      id: item?.id ?? null,
      values: Object.fromEntries(fields.map((field) => [field.key, item ? String(item[field.key]) : ''])),
    });
  }

  function changeSort(field: CatalogField) {
    if (sortKey === field.key) {
      setAscending(!ascending);
    } else {
      setSortKey(field.key);
      setAscending(true);
    }
  }

  const term = search.trim().toLocaleLowerCase('ru');
  const sortField = fields.find((field) => field.key === sortKey)!;
  const items = (catalog.data ?? [])
    .filter((item) => fields.some((field) => displayValue(item, field).toLocaleLowerCase('ru').includes(term)))
    .sort((a, b) => {
      const comparison = sortField.kind === 'integer' || sortField.kind === 'price'
        ? Number(a[sortKey]) - Number(b[sortKey])
        : String(a[sortKey]).localeCompare(String(b[sortKey]), 'ru');
      return ascending ? comparison : -comparison;
    });

  const busy = save.isPending || remove.isPending;

  return (
    <section className="catalog-page">
      <div className="catalog-heading">
        <h1>{config.title}</h1>
        <button onClick={() => openEditor()} disabled={busy || editor !== null || deleting !== null}>Добавить</button>
      </div>

      {editor && (
        <CatalogForm
          editor={editor}
          fields={fields}
          error={save.error}
          saving={save.isPending}
          onChange={(key, value) => setEditor((current) => current && ({ ...current, values: { ...current.values, [key]: value } }))}
          onSubmit={() => save.mutate(editor)}
          onCancel={() => { setEditor(null); save.reset(); }}
        />
      )}

      {deleting && (
        <section className="catalog-form" role="alertdialog" aria-labelledby="delete-title">
          <h2 id="delete-title">Удалить запись?</h2>
          <p>{displayValue(deleting, fields[0])}</p>
          {remove.error && <p className="form-error" role="alert">{remove.error instanceof ApiError ? remove.error.message : 'Не удалось удалить запись'}</p>}
          <div className="catalog-actions">
            <button className="danger-button" onClick={() => remove.mutate(deleting.id)} disabled={remove.isPending}>Подтвердить удаление</button>
            <button className="secondary-button" onClick={() => { setDeleting(null); remove.reset(); }} disabled={remove.isPending}>Отмена</button>
          </div>
        </section>
      )}

      <label className="catalog-search">
        Поиск
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по справочнику" />
      </label>

      {catalog.isPending ? <p>Загружаем записи…</p> : catalog.isError ? (
        <div className="catalog-form">
          <p className="form-error" role="alert">{catalog.error instanceof ApiError ? catalog.error.message : 'Не удалось загрузить записи'}</p>
          <button onClick={() => catalog.refetch()}>Повторить попытку</button>
        </div>
      ) : items.length === 0 ? (
        <p className="catalog-empty">{term ? 'По запросу ничего не найдено' : 'В справочнике пока нет записей'}</p>
      ) : (
        <div className="catalog-table-wrap">
          <table className="catalog-table" aria-label={config.title}>
            <thead>
              <tr>
                {fields.map((field) => (
                  <th key={field.key} scope="col" aria-sort={sortKey === field.key ? (ascending ? 'ascending' : 'descending') : undefined}>
                    <button className="sort-button" onClick={() => changeSort(field)}>{field.label} {sortKey === field.key ? (ascending ? '↑' : '↓') : ''}</button>
                  </th>
                ))}
                <th scope="col">Действия</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {fields.map((field) => <td key={field.key}>{displayValue(item, field)}</td>)}
                  <td>
                    <div className="catalog-actions">
                      <button className="secondary-button" disabled={busy || editor !== null || deleting !== null} onClick={() => openEditor(item)}>Изменить</button>
                      <button className="delete-button" disabled={busy || editor !== null || deleting !== null} onClick={() => { remove.reset(); setDeleting(item); }}>Удалить</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
