import { db } from "../registry/database.js";

export function listBackups() {
    const backups = db.prepare(`
        SELECT
            id,
            file_name,
            database_name,
            created_at,
            size,
            checksum,
            storage_path
        FROM backups
        ORDER BY created_at DESC
    `).all();

    if (backups.length === 0) {
        console.log("No backups found.");
        return;
    }

    console.log("\n========== DB GUARDIAN BACKUPS ==========\n");

    for (const backup of backups) {
        console.log(backup);
        console.log("-----------------------------------------");
    }
}