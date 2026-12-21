import { useState } from 'react';

export default function App() {
  const [message, setMessage] = useState('');

  async function checkApi() {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error('API unavailable');
      const data: { status: string; service: string } = await response.json();
      setMessage(`${data.service}: ${data.status}`);
    } catch {
      setMessage('Сервер недоступен. Проверьте запуск backend.');
    }
  }

  return (
    <main>
      <h1>SkyBook</h1>
      <p>Проверка подключения к серверу</p>
      <button onClick={checkApi}>Проверить API</button>
      <p aria-live="polite">{message}</p>
    </main>
  );
}
