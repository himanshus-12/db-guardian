import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    getBackupDirectory,
    isPathInsideDirectory,
    validateBackupFileName,
    validateRequiredEnv,
} from "./config.js";

describe("config helpers", () => {
    it("validates required env vars and rejects empty or missing values", () => {
        expect(() =>
            validateRequiredEnv(["PGHOST", "PGPORT"], {
                PGHOST: "localhost",
                PGPORT: "5432",
            })
        ).not.toThrow();

        expect(() =>
            validateRequiredEnv(["PGHOST"], { PGHOST: "   " })
        ).toThrow("PGHOST is not configured");
    });

    it("rejects out-of-range or non-integer PGPORT values", () => {
        expect(() =>
            validateRequiredEnv(["PGPORT"], { PGPORT: "70000" })
        ).toThrow("valid port number");

        expect(() =>
            validateRequiredEnv(["PGPORT"], { PGPORT: "0" })
        ).toThrow("valid port number");

        expect(() =>
            validateRequiredEnv(["PGPORT"], { PGPORT: "5432.5" })
        ).toThrow("valid port number");
    });

    it("resolves backup directory from BACKUP_DIR or defaults to backups", () => {
        expect(getBackupDirectory({})).toBe(path.resolve("backups"));
        expect(getBackupDirectory({ BACKUP_DIR: "custom-dir" })).toBe(
            path.resolve("custom-dir")
        );
    });

    it("accepts safe backup filenames and rejects traversal inputs", () => {
        expect(() =>
            validateBackupFileName("postgres-2026-12-27T09-24-23-921Z.dump")
        ).not.toThrow();

        for (const bad of ["", ".", "..", "../a.dump", "dir\\a.dump", "dir/a.dump", " a.dump "]) {
            expect(() => validateBackupFileName(bad)).toThrow("Invalid backup filename");
        }
    });

    it("checks directory containment safely including sibling-prefix directories", () => {
        const base = path.resolve("tmp-backups");
        const inside = path.join(base, "file.dump");
        const siblingPrefix = path.resolve("tmp-backups-evil", "file.dump");
        const parent = path.resolve("file.dump");

        expect(isPathInsideDirectory(inside, base)).toBe(true);
        expect(isPathInsideDirectory(base, base)).toBe(false);
        expect(isPathInsideDirectory(siblingPrefix, base)).toBe(false);
        expect(isPathInsideDirectory(parent, base)).toBe(false);
    });
});
