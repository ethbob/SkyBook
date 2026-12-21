import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { CatalogField } from './catalogs';

export interface CatalogEditor {
  id: number | null;
  values: Record<string, string>;
}

interface CatalogFormProps {
  editor: CatalogEditor;
  fields: readonly CatalogField[];
  error: Error | null;
  saving: boolean;
  onChange: (key: string, value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

export default function CatalogForm({ editor, fields, error, saving, onChange, onSubmit, onCancel }: CatalogFormProps) {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {};

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saving) onSubmit();
  }

  return (
    <section className="catalog-form" aria-labelledby="catalog-form-title">
      <h2 id="catalog-form-title">{editor.id === null ? 'Добавить запись' : 'Редактировать запись'}</h2>
      <form onSubmit={handleSubmit}>
        <div className="catalog-fields">
          {fields.map((field) => (
            <label key={field.key}>
              {field.label}
              {field.kind === 'textarea' ? (
                <textarea required rows={3} maxLength={field.maxLength} value={editor.values[field.key]} onChange={(event) => onChange(field.key, event.target.value)} disabled={saving} />
              ) : (
                <input
                  required
                  type={field.kind === 'integer' || field.kind === 'price' ? 'number' : 'text'}
                  min={field.min}
                  max={field.max}
                  step={field.kind === 'price' ? '0.01' : field.kind === 'integer' ? '1' : undefined}
                  maxLength={field.maxLength}
                  placeholder={field.placeholder}
                  value={editor.values[field.key]}
                  onChange={(event) => onChange(field.key, event.target.value)}
                  disabled={saving}
                />
              )}
              {field.hint && <small>{field.hint}</small>}
              {fieldErrors[field.key] && <span className="field-error">{fieldErrors[field.key][0]}</span>}
            </label>
          ))}
        </div>
        {error && <p className="form-error" role="alert">{error instanceof ApiError ? error.message : 'Не удалось сохранить запись'}</p>}
        <div className="catalog-actions">
          <button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Отмена</button>
        </div>
      </form>
    </section>
  );
}
