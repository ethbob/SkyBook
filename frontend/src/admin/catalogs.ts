export interface CatalogField {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'integer' | 'price';
  placeholder?: string;
  hint?: string;
  min?: number;
  max?: number;
  maxLength?: number;
}

interface CatalogConfig {
  title: string;
  fields: readonly CatalogField[];
}

export const catalogs = {
  airports: {
    title: 'Аэропорты',
    fields: [
      { key: 'airportCode', label: 'Код аэропорта', kind: 'text', placeholder: 'MSQ', maxLength: 3 },
      { key: 'name', label: 'Название', kind: 'text', maxLength: 150 },
      { key: 'city', label: 'Город', kind: 'text', maxLength: 150 },
      { key: 'country', label: 'Страна', kind: 'text', maxLength: 150 },
    ],
  },
  aircrafts: {
    title: 'Самолёты',
    fields: [
      { key: 'registrationNumber', label: 'Бортовой номер', kind: 'text', placeholder: 'EW-101', maxLength: 30 },
      { key: 'model', label: 'Модель', kind: 'text', placeholder: 'Boeing 737', maxLength: 150 },
      { key: 'rowCount', label: 'Количество рядов', kind: 'integer', min: 1, max: 200 },
      { key: 'seatLayout', label: 'Конфигурация кресел', kind: 'text', placeholder: 'ABC|DEF', hint: 'Символ | разделяет группы кресел проходом. Буквы кресел должны быть уникальными.' },
    ],
  },
  tariffs: {
    title: 'Тарифы',
    fields: [
      { key: 'name', label: 'Название', kind: 'text', maxLength: 150 },
      { key: 'description', label: 'Описание', kind: 'textarea', maxLength: 1000 },
      { key: 'additionalPrice', label: 'Доплата (USD)', kind: 'price', min: 0 },
      { key: 'includedBaggageKg', label: 'Багаж, кг', kind: 'integer', min: 0 },
    ],
  },
  services: {
    title: 'Дополнительные услуги',
    fields: [
      { key: 'name', label: 'Название', kind: 'text', maxLength: 150 },
      { key: 'description', label: 'Описание', kind: 'textarea', maxLength: 1000 },
      { key: 'price', label: 'Стоимость (USD)', kind: 'price', min: 0 },
    ],
  },
} satisfies Record<string, CatalogConfig>;

export type CatalogResource = keyof typeof catalogs;
