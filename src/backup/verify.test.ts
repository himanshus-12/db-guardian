import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateChecksum } from "./checksum.js";
import { verifyBackup } from "./verify.js";
import { initializeDatabase, insertBackup } from "../registry/database.js";

describe("verifyBackup", () => {
    let testDirectory: string;
    let testDb: DatabaseSync;
    let backupFile: string;
    let checksum: string;

    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});

        testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "db-guardian-verify-"));
        testDb = new DatabaseSync(path.join(testDirectory, "test.sqlite"));
        initializeDatabase(testDb);

        backupFile = path.join(testDirectory, "good.dump");
        fs.writeFileSync(backupFile, "trusted backup bytes");
        checksum = generateChecksum(backupFile);

        insertBackup(
            {
                fileName: "good.dump",
                databaseName: "test_db",
                createdAt: "2026-12-27T00:00:00.000Z",
                size: fs.statSync(backupFile).size,
                checksum,
                storagePath: backupFile,
            },
            testDb
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
        testDb.close();
        fs.rmSync(testDirectory, { recursive: true, force: true });
    });

    it("passes verification when the backup file matches its stored checksum", () => {
        const result = verifyBackup("good.dump", testDb);

        expect(result.fileName).toBe("good.dump");
        expect(result.checksum).toBe(checksum);
    });

    it("throws when the backup is not registered in SQLite", () => {
        expect(() => verifyBackup("unknown.dump", testDb)).toThrow("not found in registry");
    });

    it("throws when the backup file is missing from disk", () => {
        fs.unlinkSync(backupFile);

        expect(() => verifyBackup("good.dump", testDb)).toThrow("missing");
    });

    it("throws when the backup file is empty", () => {
        fs.writeFileSync(backupFile, "");

        expect(() => verifyBackup("good.dump", testDb)).toThrow("empty");
    });

    it("detects corrupted backups via checksum mismatch", () => {
        fs.writeFileSync(backupFile, "tampered backup bytes");

        expect(() => verifyBackup("good.dump", testDb)).toThrow("Checksum mismatch");
    });

    it("rejects invalid path-traversal filenames", () => {
        expect(() => verifyBackup("../secret.dump", testDb)).toThrow("Invalid backup filename");
    });
});
