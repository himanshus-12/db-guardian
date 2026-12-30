import type { DatabaseSync } from "node:sqlite";
import { db, getBackupByFileName } from "../registry/database.js";
import { validateBackupFileName } from "../utils/config.js";

export function showBackupInfo(
    fileName: string,
    database: DatabaseSync = db
): void {
    validateBackupFileName(fileName);

    const backup = getBackupByFileName(fileName, database);

    if (!backup) {
        throw new Error(`Backup not found in registry: ${fileName}`);
    }

    console.log("\n========== BACKUP INFORMATION ==========\n");
    console.log(`ID:        ${backup.id}`);
    console.log(`File:      ${backup.file_name}`);
    console.log(`Database:  ${backup.database_name}`);
    console.log(`Created:   ${backup.created_at}`);
    console.log(`Size:      ${backup.size} bytes`);
    console.log(`SHA-256:   ${backup.checksum}`);
    console.log(`Path:      ${backup.storage_path}`);
    console.log("\n========================================");
}
