import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { db, getBackupByFileName } from "../registry/database.js";
import { validateBackupFileName } from "../utils/config.js";
import { generateChecksum } from "./checksum.js";

export function verifyBackup(
    fileName: string,
    database: DatabaseSync = db
): { fileName: string; checksum: string; storagePath: string } {
    validateBackupFileName(fileName);

    const backup = getBackupByFileName(fileName, database);

    if (!backup) {
        throw new Error(`Backup not found in registry: ${fileName}`);
    }

    if (!fs.existsSync(backup.storage_path)) {
        throw new Error(`Backup file is missing: ${backup.storage_path}`);
    }

    const stats = fs.statSync(backup.storage_path);
    if (!stats.isFile()) {
        throw new Error(`Backup path is not a file: ${backup.storage_path}`);
    }

    if (stats.size === 0) {
        throw new Error(`Backup file is empty: ${backup.storage_path}`);
    }

    const currentChecksum = generateChecksum(backup.storage_path);

    if (currentChecksum !== backup.checksum) {
        throw new Error(
            `Backup corrupted! Checksum mismatch. Expected: ${backup.checksum}, Actual: ${currentChecksum}`
        );
    }

    console.log("Backup verification successful.");
    console.log("File:", fileName);
    console.log("SHA-256:", currentChecksum);

    return {
        fileName,
        checksum: currentChecksum,
        storagePath: backup.storage_path,
    };
}
