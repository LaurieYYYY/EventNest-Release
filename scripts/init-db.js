import { databasePath } from '../server/config.js';
import { openDatabase } from '../server/db/index.js';

const db = openDatabase(databasePath());
db.close();
console.log('EventNest database is initialized.');
