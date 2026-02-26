import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, 'server', 'ada.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        db.run('ALTER TABLE users ADD COLUMN avatar TEXT', (err) => {
            if (err) {
                console.error("Column might already exist or err:", err.message);
            } else {
                console.log("Successfully added avatar column.");
            }
            db.close();
        });
    }
});
