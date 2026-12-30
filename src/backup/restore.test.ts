import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spawnMock = vi.fn();

vi.mock("node:child_process", () => ({
    spawn: (...args: unknown[]) => spawnMock(...args),
}));

import { generateChecksum } from "./checksum.js";
import { restoreBackup } from "./restore.js";
import { initializeDatabase, insertBackup } from "../registry/database.js";

function createFakeProcess() {
    const proc = new EventEmitter() as EventEmitter & { stderr: EventEmitter };
    proc.stderr = new EventEmitter();
    return proc;
}

describe("restoreBackup", () => {
    let testDirectory: string;
    let pgBinDir: string;
    let backupFile: string;
    let testDb: DatabaseSync;
    let env: NodeJS.ProcessEnv;

    beforeEach(() => {
        spawnMock.mockReset();
        vi.spyOn(console, "log").mockImplementation(() => {});

        testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "db-guardian-restore-"));
        pgBinDir = path.join(testDirectory, "pg-bin");
        fs.mkdirSync(pgBinDir, { recursive: true });

        const executableName = process.platform === "win32" ? "pg_restore.exe" : "pg_restore";
        fs.writeFileSync(path.join(pgBinDir, executableName), "");

        testDb = new DatabaseSync(path.join(testDirectory, "test.sqlite"));
        initializeDatabase(testDb);

        backupFile = path.join(testDirectory, "sample.dump");
        fs.writeFileSync(backupFile, "valid backup content");

        insertBackup(
            {
                fileName: "sample.dump",
                databaseName: "source_db",
                createdAt: "2026-12-27T00:00:00.000Z",
                size: fs.statSync(backupFile).size,
                checksum: generateChecksum(backupFile),
                storagePath: backupFile,
            },
            testDb
        );

        env = {
            PGHOST: "localhost",
            PGPORT: "5432",
            PGUSER: "placeholder_user",
            PGDATABASE: "source_db",
            PGPASSWORD: "placeholder_password",
            PG_BIN_DIR: pgBinDir,
            PGRESTORE_DATABASE: "restore_test_db",
        };
    });

    afterEach(() => {
        vi.restoreAllMocks();
        testDb.close();
        fs.rmSync(testDirectory, { recursive: true, force: true });
    });

    it("restores successfully when checksum passes and user confirms", async () => {
        spawnMock.mockImplementation(() => {
            const proc = createFakeProcess();
            setImmediate(() => proc.emit("close", 0));
            return proc;
        });

        const confirm = vi.fn().mockResolvedValue(true);
        const result = await restoreBackup("sample.dump", { database: testDb, env, confirm });

        expect(confirm).toHaveBeenCalledWith({
            fileName: "sample.dump",
            targetDatabase: "restore_test_db",
            host: "localhost",
            port: "5432",
            isSameAsSource: false,
        });
        expect(result).toEqual({
            fileName: "sample.dump",
            targetDatabase: "restore_test_db",
        });
        expect(spawnMock).toHaveBeenCalledTimes(1);
    });

    it("flags isSameAsSource when PGRESTORE_DATABASE matches PGDATABASE", async () => {
        env.PGRESTORE_DATABASE = "source_db";
        const confirm = vi.fn().mockResolvedValue(false);

        await expect(
            restoreBackup("sample.dump", { database: testDb, env, confirm })
        ).rejects.toThrow("cancelled");

        expect(confirm).toHaveBeenCalledWith(
            expect.objectContaining({ isSameAsSource: true })
        );
        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when PGRESTORE_DATABASE is not configured", async () => {
        delete env.PGRESTORE_DATABASE;

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("PGRESTORE_DATABASE is not configured");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when pg_restore executable is missing", async () => {
        env.PG_BIN_DIR = path.join(testDirectory, "missing-bin");

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("not found");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when the backup is missing from the registry", async () => {
        await expect(
            restoreBackup("missing.dump", { database: testDb, env })
        ).rejects.toThrow("not found in registry");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when the backup file is missing from disk", async () => {
        fs.unlinkSync(backupFile);

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("Backup file not found");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("aborts restore before spawning pg_restore if checksum verification fails", async () => {
        fs.writeFileSync(backupFile, "corrupted backup content");

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("integrity check failed");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when pg_restore emits a process error", async () => {
        spawnMock.mockImplementation(() => {
            const proc = createFakeProcess();
            setImmediate(() => proc.emit("error", new Error("ENOENT")));
            return proc;
        });

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("Failed to start pg_restore");
    });

    it("never reports success when pg_restore exits with a non-zero code", async () => {
        spawnMock.mockImplementation(() => {
            const proc = createFakeProcess();
            setImmediate(() => {
                proc.stderr.emit("data", Buffer.from("database \"restore_test_db\" does not exist"));
                proc.emit("close", 1);
            });
            return proc;
        });

        await expect(
            restoreBackup("sample.dump", { database: testDb, env })
        ).rejects.toThrow("does not exist");
    });
});
