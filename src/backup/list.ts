import type { DatabaseSync } from "node:sqlite";
import { db, getAllBackups } from "../registry/database.js";

export function listBackups(database: DatabaseSync = db): void {
    const backups = getAllBackups(database);

    if (backups.length === 0) {
        console.log("No backups found.");
        return;
    }

    console.log("\n========== DB GUARDIAN BACKUPS ==========\n");

    for (const backup of backups) {
        console.log(`File:      ${backup.file_name}`);
        console.log(`Database:  ${backup.database_name}`);
        console.log(`Created:   ${backup.created_at}`);
        console.log(`Size:      ${backup.size} bytes`);
        console.log(`SHA-256:   ${backup.checksum}`);
        console.log(`Path:      ${backup.storage_path}`);
        console.log("-----------------------------------------");
    }
}
