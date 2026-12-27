
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

function initializeDatabase(db: DatabaseSync) {
    db.exec(`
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

    const columns = db.prepare("PRAGMA table_info(backups)").all() as {
        name: string;
    }[];

    const columnNames = columns.map((column) => column.name);

    if (!columnNames.includes("storage_provider")) {
        db.exec(`
            ALTER TABLE backups
            ADD COLUMN storage_provider TEXT NOT NULL DEFAULT 'local'
        `);
    }

    if (!columnNames.includes("s3_bucket")) {
        db.exec(`
            ALTER TABLE backups ADD COLUMN s3_bucket TEXT
        `);
    }

    if (!columnNames.includes("s3_key")) {
        db.exec(`
            ALTER TABLE backups ADD COLUMN s3_key TEXT
        `);
    }
}

const dataDir = path.resolve("data");

if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "db-guardian.sqlite");

export const db = new DatabaseSync(dbPath);

initializeDatabase(db);

export function insertBackup(
    backup: {
        fileName: string;
        databaseName: string;
        createdAt: string;
        size: number;
        checksum: string;
        storagePath: string;
    },
    database: DatabaseSync = db
) {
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

export function migrateManifest(
    records: {
        fileName: string;
        database: string;
        createdAt: string;
        size: number;
        checksum: string;
    }[],
    database: DatabaseSync = db
) {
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

    for (const record of records) {
        const result = stmt.run(
            record.fileName,
            record.database,
            record.createdAt,
            record.size,
            record.checksum,
            path.resolve("backups", record.fileName)
        );

        if (result.changes > 0) {
            migrated++;
        } else {
            skipped++;
        }
    }

    return { migrated, skipped };
}
