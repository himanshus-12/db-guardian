
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { insertBackup, migrateManifest } from "./database.js";

describe("SQLite Registry", () => {
    let testDb: DatabaseSync;
    let testDirectory: string;

    beforeEach(() => {
        testDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "db-guardian-registry-")
        );

        testDb = new DatabaseSync(
            path.join(testDirectory, "test.sqlite")
        );

        testDb.exec(`
            CREATE TABLE backups (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_name TEXT NOT NULL UNIQUE,
                database_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                size INTEGER NOT NULL,
                checksum TEXT NOT NULL,
                storage_path TEXT NOT NULL
            );
        `);
    });

    afterEach(() => {
        testDb.close();

        fs.rmSync(testDirectory, {
            recursive: true,
            force: true
        });
    });

    it("should insert a backup into the registry", () => {
        insertBackup({
            fileName: "backup.dump",
            databaseName: "test_db",
            createdAt: "2026-12-27",
            size: 1024,
            checksum: "abc123",
            storagePath: "backups/backup.dump"
        }, testDb);

        const result = testDb.prepare(
            "SELECT * FROM backups WHERE file_name = ?"
        ).get("backup.dump") as {
            file_name: string;
            database_name: string;
            size: number;
        };

        expect(result.file_name).toBe("backup.dump");
        expect(result.database_name).toBe("test_db");
        expect(result.size).toBe(1024);
    });

    it("should reject duplicate backup filenames", () => {
        const backup = {
            fileName: "backup.dump",
            databaseName: "test_db",
            createdAt: "2026-12-27",
            size: 1024,
            checksum: "abc123",
            storagePath: "backups/backup.dump"
        };

        insertBackup(backup, testDb);

        expect(() => insertBackup(backup, testDb)).toThrow();
    });

    it("should migrate manifest records into the registry", () => {
        const result = migrateManifest([
            {
                fileName: "old-backup.dump",
                database: "test_db",
                createdAt: "2026-12-26",
                size: 2048,
                checksum: "xyz789"
            }
        ], testDb);

        expect(result.migrated).toBe(1);
        expect(result.skipped).toBe(0);
    });

    it("should skip duplicate manifest records", () => {
        const record = {
            fileName: "old-backup.dump",
            database: "test_db",
            createdAt: "2026-12-26",
            size: 2048,
            checksum: "xyz789"
        };

        const first = migrateManifest([record], testDb);
        const second = migrateManifest([record], testDb);

        expect(first.migrated).toBe(1);
        expect(second.migrated).toBe(0);
        expect(second.skipped).toBe(1);
    });
});
