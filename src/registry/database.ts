import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export interface BackupRecord {
    id: number;
    file_name: string;
    database_name: string;
    created_at: string;
    size: number;
    checksum: string;
    storage_path: string;
}

export interface NewBackup {
    fileName: string;
    databaseName: string;
    createdAt: string;
    size: number;
    checksum: string;
    storagePath: string;
}

export interface ManifestRecord {
    fileName: string;
    database: string;
    createdAt: string;
    size: number;
    checksum: string;
}

export function initializeDatabase(database: DatabaseSync): void {
    database.exec(`
        CREATE TABLE IF NOT EXISTS backups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_name TEXT NOT NULL UNIQUE,
            database_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            size INTEGER NOT NULL,
            checksum TEXT NOT NULL,
            storage_path TEXT NOT NULL
        );
    `);
}

const dataDir = path.resolve("data");

if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "db-guardian.sqlite");

export const db = new DatabaseSync(dbPath);

initializeDatabase(db);

export function insertBackup(
    backup: NewBackup,
    database: DatabaseSync = db
): void {
    const stmt = database.prepare(`
        INSERT INTO backups (
            file_name,
            database_name,
            created_at,
            size,
            checksum,
            storage_path
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
        backup.fileName,
        backup.databaseName,
        backup.createdAt,
        backup.size,
        backup.checksum,
        backup.storagePath
    );
}

export function getBackupByFileName(
    fileName: string,
    database: DatabaseSync = db
): BackupRecord | undefined {
    return database.prepare(`
        SELECT
            id,
            file_name,
            database_name,
            created_at,
            size,
            checksum,
            storage_path
        FROM backups
        WHERE file_name = ?
    `).get(fileName) as BackupRecord | undefined;
}

export function getAllBackups(database: DatabaseSync = db): BackupRecord[] {
    return database.prepare(`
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
    `).all() as unknown as BackupRecord[];
}

export function deleteBackupRecord(
    fileName: string,
    database: DatabaseSync = db
): number {
    const result = database.prepare(`
        DELETE FROM backups
        WHERE file_name = ?
    `).run(fileName);

    return Number(result.changes);
}

function isValidManifestRecord(value: unknown): value is ManifestRecord {
    if (typeof value !== "object" || value === null) {
        return false;
    }

    const record = value as Record<string, unknown>;

    return (
        typeof record.fileName === "string" &&
        record.fileName.trim() !== "" &&
        path.basename(record.fileName) === record.fileName &&
        !record.fileName.includes("/") &&
        !record.fileName.includes("\\") &&
        typeof record.database === "string" &&
        record.database.trim() !== "" &&
        typeof record.createdAt === "string" &&
        record.createdAt.trim() !== "" &&
        typeof record.size === "number" &&
        Number.isFinite(record.size) &&
        record.size >= 0 &&
        typeof record.checksum === "string" &&
        record.checksum.trim() !== ""
    );
}

export function migrateManifest(
    records: ManifestRecord[],
    database: DatabaseSync = db,
    backupDirectory: string = path.resolve(process.env.BACKUP_DIR?.trim() || "backups")
): { migrated: number; skipped: number } {
    if (!Array.isArray(records)) {
        throw new Error("Manifest data must be an array of backup records.");
    }

    const stmt = database.prepare(`
        INSERT OR IGNORE INTO backups (
            file_name,
            database_name,
            created_at,
            size,
            checksum,
            storage_path
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    let migrated = 0;
    let skipped = 0;

    database.exec("BEGIN");

    try {
        for (const record of records) {
            if (!isValidManifestRecord(record)) {
                throw new Error(
                    "Manifest contains an invalid backup record."
                );
            }

            const result = stmt.run(
                record.fileName,
                record.database,
                record.createdAt,
                record.size,
                record.checksum,
                path.resolve(backupDirectory, record.fileName)
            );

            if (result.changes > 0) {
                migrated++;
            } else {
                skipped++;
            }
        }

        database.exec("COMMIT");
    } catch (error) {
        database.exec("ROLLBACK");
        throw error;
    }

    return { migrated, skipped };
}
