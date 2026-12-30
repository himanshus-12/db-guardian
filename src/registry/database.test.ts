
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
    deleteBackupRecord,
    getAllBackups,
    getBackupByFileName,
    initializeDatabase,
    insertBackup,
    migrateManifest,
} from "./database.js";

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

        initializeDatabase(testDb);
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

    it("should fetch, list in descending order, and delete backup records", () => {
        insertBackup({
            fileName: "older.dump",
            databaseName: "test_db",
            createdAt: "2026-12-25T10:00:00.000Z",
            size: 100,
            checksum: "aaa",
            storagePath: "backups/older.dump"
        }, testDb);

        insertBackup({
            fileName: "newer.dump",
            databaseName: "test_db",
            createdAt: "2026-12-27T10:00:00.000Z",
            size: 200,
            checksum: "bbb",
            storagePath: "backups/newer.dump"
        }, testDb);

        const all = getAllBackups(testDb);
        expect(all.map((b) => b.file_name)).toEqual(["newer.dump", "older.dump"]);
        expect(getBackupByFileName("older.dump", testDb)?.size).toBe(100);
        expect(deleteBackupRecord("older.dump", testDb)).toBe(1);
        expect(getBackupByFileName("older.dump", testDb)).toBeUndefined();
    });

    it("should reject invalid manifest records and roll back atomically", () => {
        expect(() =>
            migrateManifest([
                {
                    fileName: "valid.dump",
                    database: "test_db",
                    createdAt: "2026-12-27T00:00:00.000Z",
                    size: 512,
                    checksum: "abc123"
                },
                {
                    fileName: "../escape.dump",
                    database: "test_db",
                    createdAt: "2026-12-27T00:00:00.000Z",
                    size: 512,
                    checksum: "def456"
                }
            ], testDb, testDirectory)
        ).toThrow("invalid backup record");

        expect(getAllBackups(testDb)).toHaveLength(0);
    });

    it("should reject non-array manifest input", () => {
        expect(() =>
            migrateManifest(
                { fileName: "bad.dump" } as unknown as [],
                testDb,
                testDirectory
            )
        ).toThrow("array");
    });
});
