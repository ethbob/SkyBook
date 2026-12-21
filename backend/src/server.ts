import express from 'express';

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(express.json());

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', service: 'SkyBook API' });
});

app.listen(port, '127.0.0.1', () => {
  console.log(`SkyBook API is running on http://localhost:${port}`);
});
