// Снять резервную копию базы сейчас: npm run backup. Сервер можно не останавливать.
import { backupNow } from '../src/backup.js';

console.log(`Копия готова: ${backupNow()}`);
