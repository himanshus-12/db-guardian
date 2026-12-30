import { db, getAllBackups } from "./database.js";

try {
    const backups = getAllBackups(db);
    console.log(backups);
} finally {
    db.close();
}
