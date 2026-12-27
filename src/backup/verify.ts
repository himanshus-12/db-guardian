import fs from "fs";
import { db } from "../registry/database.js";
import { generateChecksum } from "./checksum.js";

export function verifyBackup(fileName: string) {
    const stmt = db.prepare(`
        SELECT checksum, storage_path
        FROM backups
        WHERE file_name = ?
    `);

    const backup = stmt.get(fileName) as
        | { checksum: string; storage_path: string }
        | undefined;

    if (!backup) {
        console.log("Backup not found in SQLite registry!");
        return;
    }

    if (!fs.existsSync(backup.storage_path)) {
        console.log("Backup file is missing!");
        return;
    }

    const currentChecksum = generateChecksum(backup.storage_path);

    if (currentChecksum === backup.checksum) {
        console.log("Backup verification successful!");
        console.log("SHA-256:", currentChecksum);
    } else {
        console.log("BACKUP CORRUPTED! Checksum mismatch.");
        console.log("Expected:", backup.checksum);
        console.log("Actual:", currentChecksum);
    }
}
