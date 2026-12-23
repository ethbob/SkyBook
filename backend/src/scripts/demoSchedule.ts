type AirportData = {
  airportCode: string;
  city: string;
  name: string;
  country: string;
};

type Destination = AirportData & { duration: number; price: number; frequency?: number };

export const minsk: AirportData = {
  airportCode: 'MSQ', city: 'Минск', name: 'Национальный аэропорт Минск', country: 'Беларусь',
};

// Approximate times and prices are intentionally synthetic, for the coursework.
export const destinations: Destination[] = [
  { airportCode: 'SVO', city: 'Москва', name: 'Шереметьево', country: 'Россия', duration: 85, price: 85, frequency: 4 },
  { airportCode: 'DME', city: 'Москва', name: 'Домодедово', country: 'Россия', duration: 90, price: 75, frequency: 3 },
  { airportCode: 'VKO', city: 'Москва', name: 'Внуково', country: 'Россия', duration: 90, price: 80, frequency: 3 },
  { airportCode: 'LED', city: 'Санкт-Петербург', name: 'Пулково', country: 'Россия', duration: 95, price: 90, frequency: 3 },
  { airportCode: 'KZN', city: 'Казань', name: 'Казань', country: 'Россия', duration: 145, price: 125 },
  { airportCode: 'SVX', city: 'Екатеринбург', name: 'Кольцово', country: 'Россия', duration: 195, price: 170 },
  { airportCode: 'AER', city: 'Сочи', name: 'Сочи', country: 'Россия', duration: 210, price: 160, frequency: 2 },
  { airportCode: 'IST', city: 'Стамбул', name: 'Аэропорт Стамбул', country: 'Турция', duration: 165, price: 120, frequency: 4 },
  { airportCode: 'SAW', city: 'Стамбул', name: 'Сабиха Гёкчен', country: 'Турция', duration: 175, price: 115, frequency: 2 },
  { airportCode: 'AYT', city: 'Анталья', name: 'Анталья', country: 'Турция', duration: 210, price: 170, frequency: 3 },
  { airportCode: 'ESB', city: 'Анкара', name: 'Эсенбога', country: 'Турция', duration: 200, price: 145 },
  { airportCode: 'ADB', city: 'Измир', name: 'Аднан Мендерес', country: 'Турция', duration: 205, price: 155 },
  { airportCode: 'DLM', city: 'Даламан', name: 'Даламан', country: 'Турция', duration: 220, price: 180 },
  { airportCode: 'HAN', city: 'Ханой', name: 'Нойбай', country: 'Вьетнам', duration: 570, price: 480, frequency: 2 },
  { airportCode: 'SGN', city: 'Хошимин', name: 'Таншоннят', country: 'Вьетнам', duration: 615, price: 510 },
  { airportCode: 'DAD', city: 'Дананг', name: 'Дананг', country: 'Вьетнам', duration: 600, price: 495 },
  { airportCode: 'CXR', city: 'Нячанг', name: 'Камрань', country: 'Вьетнам', duration: 615, price: 520 },
  { airportCode: 'PQC', city: 'Фукуок', name: 'Фукуок', country: 'Вьетнам', duration: 640, price: 540 },
  { airportCode: 'PEK', city: 'Пекин', name: 'Шоуду', country: 'Китай', duration: 470, price: 420, frequency: 2 },
  { airportCode: 'PKX', city: 'Пекин', name: 'Дасин', country: 'Китай', duration: 480, price: 430 },
  { airportCode: 'PVG', city: 'Шанхай', name: 'Пудун', country: 'Китай', duration: 520, price: 460, frequency: 2 },
  { airportCode: 'CAN', city: 'Гуанчжоу', name: 'Байюнь', country: 'Китай', duration: 550, price: 470 },
  { airportCode: 'SZX', city: 'Шэньчжэнь', name: 'Баоань', country: 'Китай', duration: 560, price: 480 },
  { airportCode: 'HKG', city: 'Гонконг', name: 'Международный аэропорт Гонконга', country: 'Китай', duration: 565, price: 490 },
  { airportCode: 'CTU', city: 'Чэнду', name: 'Шуанлю', country: 'Китай', duration: 490, price: 450 },
  { airportCode: 'DXB', city: 'Дубай', name: 'Международный аэропорт Дубая', country: 'ОАЭ', duration: 350, price: 265, frequency: 3 },
  { airportCode: 'AUH', city: 'Абу-Даби', name: 'Международный аэропорт Зайда', country: 'ОАЭ', duration: 360, price: 255 },
  { airportCode: 'DOH', city: 'Доха', name: 'Хамад', country: 'Катар', duration: 340, price: 250 },
  { airportCode: 'TBS', city: 'Тбилиси', name: 'Тбилиси', country: 'Грузия', duration: 210, price: 155, frequency: 2 },
  { airportCode: 'BUS', city: 'Батуми', name: 'Батуми', country: 'Грузия', duration: 205, price: 165 },
  { airportCode: 'EVN', city: 'Ереван', name: 'Звартноц', country: 'Армения', duration: 220, price: 160 },
  { airportCode: 'GYD', city: 'Баку', name: 'Гейдар Алиев', country: 'Азербайджан', duration: 235, price: 175 },
  { airportCode: 'ALA', city: 'Алматы', name: 'Алматы', country: 'Казахстан', duration: 310, price: 210 },
  { airportCode: 'NQZ', city: 'Астана', name: 'Нурсултан Назарбаев', country: 'Казахстан', duration: 280, price: 195 },
  { airportCode: 'TAS', city: 'Ташкент', name: 'Ташкент', country: 'Узбекистан', duration: 300, price: 215 },
  { airportCode: 'SKD', city: 'Самарканд', name: 'Самарканд', country: 'Узбекистан', duration: 305, price: 220 },
  { airportCode: 'BKK', city: 'Бангкок', name: 'Суварнабхуми', country: 'Таиланд', duration: 600, price: 510 },
  { airportCode: 'HKT', city: 'Пхукет', name: 'Пхукет', country: 'Таиланд', duration: 625, price: 550 },
  { airportCode: 'DEL', city: 'Дели', name: 'Индира Ганди', country: 'Индия', duration: 455, price: 390 },
  { airportCode: 'CAI', city: 'Каир', name: 'Каир', country: 'Египет', duration: 270, price: 205 },
  { airportCode: 'HRG', city: 'Хургада', name: 'Хургада', country: 'Египет', duration: 290, price: 230, frequency: 2 },
  { airportCode: 'SSH', city: 'Шарм-эш-Шейх', name: 'Шарм-эш-Шейх', country: 'Египет', duration: 285, price: 225 },
  { airportCode: 'MLE', city: 'Мале', name: 'Велана', country: 'Мальдивы', duration: 550, price: 520 },
];

type DemoRoute = {
  from: string;
  to: string;
  duration: number;
  price: number;
  frequency: number;
};

export const demoRoutes: DemoRoute[] = [
  ...destinations.map(({ airportCode, duration, price, frequency = 1 }) => ({
    from: minsk.airportCode, to: airportCode, duration, price, frequency,
  })),
  { from: 'SVO', to: 'IST', duration: 255, price: 180, frequency: 4 },
  { from: 'VKO', to: 'AYT', duration: 270, price: 195, frequency: 3 },
  { from: 'DME', to: 'DXB', duration: 345, price: 270, frequency: 3 },
  { from: 'SVO', to: 'PEK', duration: 465, price: 410, frequency: 2 },
  { from: 'SVO', to: 'HAN', duration: 560, price: 470, frequency: 2 },
  { from: 'IST', to: 'PVG', duration: 580, price: 480, frequency: 2 },
  { from: 'IST', to: 'AYT', duration: 80, price: 70, frequency: 3 },
  { from: 'SAW', to: 'ADB', duration: 70, price: 65, frequency: 2 },
  { from: 'PEK', to: 'SGN', duration: 310, price: 190, frequency: 2 },
  { from: 'HAN', to: 'SGN', duration: 130, price: 85, frequency: 3 },
  { from: 'PVG', to: 'CAN', duration: 150, price: 105, frequency: 2 },
];
