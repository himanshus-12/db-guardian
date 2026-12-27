import { db } from "../registry/database.js";

export function showBackupInfo(fileName: string) {
    const stmt = db.prepare(`
        SELECT *
        FROM backups
        WHERE file_name = ?
    `);

    const backup = stmt.get(fileName);

    if (!backup) {
        console.log("Backup not found in registry!");
        return;
    }

    console.log("\n========== BACKUP INFORMATION ==========\n");

    console.log(backup);

    console.log("\n========================================");
}
