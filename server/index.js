import { createApp } from './app.js';
import { authConfig, databasePath, serverPort } from './config.js';
import { openDatabase } from './db/index.js';

try {
  const port = serverPort();
  const auth = authConfig(port);
  const db = openDatabase(databasePath());
  const server = createApp({ db, auth }).listen(port, '0.0.0.0', () => {
    console.log(`EventNest is listening on port ${port}.`);
  });

  server.once('error', (error) => {
    db.close();
    console.error('EventNest could not listen.', error.message);
    process.exitCode = 1;
  });

  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    server.close(() => db.close());
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error('EventNest could not start.', error.message);
  process.exitCode = 1;
}
