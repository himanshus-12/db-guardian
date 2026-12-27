import fs from "fs";
import { db } from "../registry/database.js";

export function deleteBackup(fileName: string) {
    const backup = db.prepare(`
        SELECT storage_path
        FROM backups
        WHERE file_name = ?
    `).get(fileName) as { storage_path: string } | undefined;

    if (!backup) {
        console.log("Backup not found in registry!");
        return;
    }

    if (fs.existsSync(backup.storage_path)) {
        fs.unlinkSync(backup.storage_path);
    }

    db.prepare(`
        DELETE FROM backups
        WHERE file_name = ?
    `).run(fileName);

    console.log("Backup deleted successfully!");
    console.log("Filename:", fileName);
}