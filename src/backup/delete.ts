import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import {
    db,
    deleteBackupRecord,
    getBackupByFileName,
} from "../registry/database.js";
import {
    getBackupDirectory,
    isPathInsideDirectory,
    validateBackupFileName,
} from "../utils/config.js";
import { removeFromManifest } from "./manifest.js";

export function deleteBackup(
    fileName: string,
    options: {
        database?: DatabaseSync;
        backupDirectory?: string;
    } = {}
): { fileName: string; fileDeleted: boolean; manifestUpdated: boolean } {
    const database = options.database ?? db;
    const backupDirectory = options.backupDirectory
        ? path.resolve(options.backupDirectory)
        : getBackupDirectory();

    validateBackupFileName(fileName);

    const backup = getBackupByFileName(fileName, database);

    if (!backup) {
        throw new Error(`Backup not found in registry: ${fileName}`);
    }

    const resolvedPath = path.resolve(backup.storage_path);
    if (!isPathInsideDirectory(resolvedPath, backupDirectory)) {
        throw new Error(
            `Refusing to delete file outside the backup directory: ${backup.storage_path}`
        );
    }

    let fileDeleted = false;
    if (fs.existsSync(resolvedPath)) {
        fs.unlinkSync(resolvedPath);
        fileDeleted = true;
    } else {
        console.log("Warning: Backup file was already missing on disk.");
    }

    deleteBackupRecord(fileName, database);
    const manifestUpdated = removeFromManifest(fileName, backupDirectory);

    console.log("Backup deleted successfully.");
    console.log("File:", fileName);

    return { fileName, fileDeleted, manifestUpdated };
}
