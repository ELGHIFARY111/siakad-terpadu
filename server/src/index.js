import { initDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

const db = initDb();

const userCountRow = db.prepare('SELECT COUNT(*) AS total FROM users').get();
if (!userCountRow || userCountRow.total === 0) {
  seedDatabase(db);
  console.log('Database SISRI To-Be kosong — auto-seed data demo awal selesai.');
}

const app = createApp(db);
const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`SISRI Terintegrasi To-Be Server listening on http://localhost:${PORT}`);
});
