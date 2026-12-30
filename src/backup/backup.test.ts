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

import { createBackup } from "./backup.js";
import { readManifest } from "./manifest.js";
import { getAllBackups, initializeDatabase } from "../registry/database.js";

function createFakeProcess() {
    const proc = new EventEmitter() as EventEmitter & { stderr: EventEmitter };
    proc.stderr = new EventEmitter();
    return proc;
}

describe("createBackup", () => {
    let testDirectory: string;
    let backupDirectory: string;
    let pgBinDir: string;
    let testDb: DatabaseSync;
    let env: NodeJS.ProcessEnv;

    beforeEach(() => {
        spawnMock.mockReset();
        vi.spyOn(console, "log").mockImplementation(() => {});

        testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "db-guardian-backup-"));
        backupDirectory = path.join(testDirectory, "custom-backups");
        pgBinDir = path.join(testDirectory, "pg-bin");
        fs.mkdirSync(pgBinDir, { recursive: true });

        const executableName = process.platform === "win32" ? "pg_dump.exe" : "pg_dump";
        fs.writeFileSync(path.join(pgBinDir, executableName), "");

        testDb = new DatabaseSync(path.join(testDirectory, "test.sqlite"));
        initializeDatabase(testDb);

        env = {
            PGHOST: "localhost",
            PGPORT: "5432",
            PGUSER: "placeholder_user",
            PGDATABASE: "placeholder_db",
            PGPASSWORD: "placeholder_password",
            PG_BIN_DIR: pgBinDir,
            BACKUP_DIR: backupDirectory,
        };
    });

    afterEach(() => {
        vi.restoreAllMocks();
        testDb.close();
        fs.rmSync(testDirectory, { recursive: true, force: true });
    });

    it("creates a backup, stores checksum in SQLite, and writes manifest in backupDirectory", async () => {
        spawnMock.mockImplementation((_cmd: string, args: string[]) => {
            const outputPath = args[args.indexOf("-f") + 1];
            const proc = createFakeProcess();

            setImmediate(() => {
                fs.writeFileSync(outputPath, "mock postgres dump content");
                proc.emit("close", 0);
            });

            return proc;
        });

        const result = await createBackup({ database: testDb, backupDirectory, env });

        expect(fs.existsSync(result.storagePath)).toBe(true);
        expect(result.checksum).toMatch(/^[a-f0-9]{64}$/);
        expect(result.size).toBe(Buffer.byteLength("mock postgres dump content"));

        const rows = getAllBackups(testDb);
        expect(rows).toHaveLength(1);
        expect(rows[0].file_name).toBe(result.fileName);
        expect(rows[0].database_name).toBe("placeholder_db");
        expect(rows[0].checksum).toBe(result.checksum);

        const manifest = readManifest(backupDirectory);
        expect(manifest).toHaveLength(1);
        expect(manifest[0].fileName).toBe(result.fileName);
        expect(manifest[0].database).toBe("placeholder_db");
        expect(manifest[0].checksum).toBe(result.checksum);
        expect(manifest[0].createdAt).toBe(rows[0].created_at);
    });

    it("rejects when a required environment variable is missing", async () => {
        delete env.PGPASSWORD;

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("PGPASSWORD is not configured");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when PGPORT is not a valid port number", async () => {
        env.PGPORT = "not-a-port";

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("PGPORT must be a valid port number");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("rejects when pg_dump executable is missing", async () => {
        env.PG_BIN_DIR = path.join(testDirectory, "nonexistent-bin");

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("not found");

        expect(spawnMock).not.toHaveBeenCalled();
    });

    it("cleans up partial file when pg_dump emits a process error", async () => {
        let outputPath = "";

        spawnMock.mockImplementation((_cmd: string, args: string[]) => {
            outputPath = args[args.indexOf("-f") + 1];
            const proc = createFakeProcess();

            setImmediate(() => {
                fs.writeFileSync(outputPath, "partial");
                proc.emit("error", new Error("ENOENT"));
                proc.emit("close", -1);
            });

            return proc;
        });

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("Failed to start pg_dump");

        expect(fs.existsSync(outputPath)).toBe(false);
        expect(getAllBackups(testDb)).toHaveLength(0);
    });

    it("handles PostgreSQL connection failures and removes incomplete backup files", async () => {
        let outputPath = "";

        spawnMock.mockImplementation((_cmd: string, args: string[]) => {
            outputPath = args[args.indexOf("-f") + 1];
            const proc = createFakeProcess();

            setImmediate(() => {
                fs.writeFileSync(outputPath, "incomplete");
                proc.stderr.emit("data", Buffer.from("connection refused"));
                proc.emit("close", 1);
            });

            return proc;
        });

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("connection refused");

        expect(fs.existsSync(outputPath)).toBe(false);
        expect(getAllBackups(testDb)).toHaveLength(0);
    });

    it("deletes empty backup file and rejects when pg_dump produces 0 bytes", async () => {
        let outputPath = "";

        spawnMock.mockImplementation((_cmd: string, args: string[]) => {
            outputPath = args[args.indexOf("-f") + 1];
            const proc = createFakeProcess();

            setImmediate(() => {
                fs.writeFileSync(outputPath, "");
                proc.emit("close", 0);
            });

            return proc;
        });

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("empty");

        expect(fs.existsSync(outputPath)).toBe(false);
        expect(getAllBackups(testDb)).toHaveLength(0);
    });

    it("rejects when pg_dump exits 0 without creating a backup file", async () => {
        spawnMock.mockImplementation(() => {
            const proc = createFakeProcess();
            setImmediate(() => proc.emit("close", 0));
            return proc;
        });

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("was not created");

        expect(getAllBackups(testDb)).toHaveLength(0);
    });

    it("rolls back SQLite entry and deletes backup file if manifest update fails", async () => {
        fs.mkdirSync(backupDirectory, { recursive: true });
        fs.writeFileSync(path.join(backupDirectory, "manifest.json"), "{ broken json");

        let outputPath = "";

        spawnMock.mockImplementation((_cmd: string, args: string[]) => {
            outputPath = args[args.indexOf("-f") + 1];
            const proc = createFakeProcess();

            setImmediate(() => {
                fs.writeFileSync(outputPath, "valid dump content");
                proc.emit("close", 0);
            });

            return proc;
        });

        await expect(
            createBackup({ database: testDb, backupDirectory, env })
        ).rejects.toThrow("not valid JSON");

        expect(fs.existsSync(outputPath)).toBe(false);
        expect(getAllBackups(testDb)).toHaveLength(0);
    });
});
