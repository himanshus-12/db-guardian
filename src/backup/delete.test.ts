import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteBackup } from "./delete.js";
import { readManifest, saveManifest } from "./manifest.js";
import { getBackupByFileName, initializeDatabase, insertBackup } from "../registry/database.js";

describe("deleteBackup", () => {
    let testDirectory: string;
    let backupDirectory: string;
    let testDb: DatabaseSync;

    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});

        testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "db-guardian-delete-"));
        backupDirectory = path.join(testDirectory, "backups");
        fs.mkdirSync(backupDirectory, { recursive: true });

        testDb = new DatabaseSync(path.join(testDirectory, "test.sqlite"));
        initializeDatabase(testDb);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        testDb.close();
        fs.rmSync(testDirectory, { recursive: true, force: true });
    });

    it("deletes the file, SQLite record, and JSON manifest entry", () => {
        const backupFile = path.join(backupDirectory, "remove-me.dump");
        fs.writeFileSync(backupFile, "dump data");

        insertBackup(
            {
                fileName: "remove-me.dump",
                databaseName: "test_db",
                createdAt: "2026-12-27T00:00:00.000Z",
                size: 9,
                checksum: "abc123",
                storagePath: backupFile,
            },
            testDb
        );
        saveManifest(backupFile, "abc123", backupDirectory, "test_db", "2026-12-27T00:00:00.000Z");

        const result = deleteBackup("remove-me.dump", {
            database: testDb,
            backupDirectory,
        });

        expect(result).toEqual({
            fileName: "remove-me.dump",
            fileDeleted: true,
            manifestUpdated: true,
        });
        expect(fs.existsSync(backupFile)).toBe(false);
        expect(getBackupByFileName("remove-me.dump", testDb)).toBeUndefined();
        expect(readManifest(backupDirectory)).toEqual([]);
    });

    it("throws when backup does not exist in the registry", () => {
        expect(() =>
            deleteBackup("missing.dump", { database: testDb, backupDirectory })
        ).toThrow("not found in registry");
    });

    it("refuses to delete a file outside the configured backup directory", () => {
        const outsideFile = path.join(testDirectory, "important.txt");
        fs.writeFileSync(outsideFile, "do not delete");

        insertBackup(
            {
                fileName: "evil.dump",
                databaseName: "test_db",
                createdAt: "2026-12-27T00:00:00.000Z",
                size: 13,
                checksum: "xyz",
                storagePath: outsideFile,
            },
            testDb
        );

        expect(() =>
            deleteBackup("evil.dump", { database: testDb, backupDirectory })
        ).toThrow("outside the backup directory");

        expect(fs.existsSync(outsideFile)).toBe(true);
        expect(getBackupByFileName("evil.dump", testDb)).toBeDefined();
    });

    it("rejects invalid path-traversal filenames", () => {
        expect(() =>
            deleteBackup("../outside.dump", { database: testDb, backupDirectory })
        ).toThrow("Invalid backup filename");

        expect(() =>
            deleteBackup("sub/backup.dump", { database: testDb, backupDirectory })
        ).toThrow("Invalid backup filename");
    });

    it("cleans up registry and manifest entries when the file is already missing on disk", () => {
        const missingFile = path.join(backupDirectory, "gone.dump");

        insertBackup(
            {
                fileName: "gone.dump",
                databaseName: "test_db",
                createdAt: "2026-12-27T00:00:00.000Z",
                size: 100,
                checksum: "abc",
                storagePath: missingFile,
            },
            testDb
        );

        fs.writeFileSync(
            path.join(backupDirectory, "manifest.json"),
            JSON.stringify([
                {
                    fileName: "gone.dump",
                    database: "test_db",
                    createdAt: "2026-12-27T00:00:00.000Z",
                    size: 100,
                    checksum: "abc",
                },
            ])
        );

        const result = deleteBackup("gone.dump", {
            database: testDb,
            backupDirectory,
        });

        expect(result).toEqual({
            fileName: "gone.dump",
            fileDeleted: false,
            manifestUpdated: true,
        });
        expect(getBackupByFileName("gone.dump", testDb)).toBeUndefined();
        expect(readManifest(backupDirectory)).toEqual([]);
    });
});
