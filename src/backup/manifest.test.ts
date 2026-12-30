
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import { readManifest, removeFromManifest, saveManifest } from "./manifest.js";

describe("saveManifest", () => {
    let testDirectory: string;
    let backupFile: string;

    beforeEach(() => {
        testDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "db-guardian-manifest-")
        );

        backupFile = path.join(testDirectory, "backup.dump");

        fs.writeFileSync(backupFile, "test backup content");
    });

    afterEach(() => {
        fs.rmSync(testDirectory, {
            recursive: true,
            force: true
        });
    });

    it("should create a manifest file", () => {
        const manifestDirectory = path.join(testDirectory, "manifest");

        saveManifest(backupFile, "abc123", manifestDirectory);

        expect(
            fs.existsSync(path.join(manifestDirectory, "manifest.json"))
        ).toBe(true);
    });

    it("should save correct backup metadata", () => {
        const manifestDirectory = path.join(testDirectory, "manifest");

        saveManifest(backupFile, "abc123", manifestDirectory);

        const manifest = JSON.parse(
            fs.readFileSync(
                path.join(manifestDirectory, "manifest.json"),
                "utf-8"
            )
        );

        expect(manifest[0].fileName).toBe("backup.dump");
        expect(manifest[0].checksum).toBe("abc123");
        expect(manifest[0].size).toBe(
            fs.statSync(backupFile).size
        );
        expect(manifest[0].createdAt).toBeTruthy();
    });

    it("should append multiple backups to the manifest", () => {
        const manifestDirectory = path.join(testDirectory, "manifest");

        saveManifest(backupFile, "abc123", manifestDirectory);
        saveManifest(backupFile, "def456", manifestDirectory);

        const manifest = JSON.parse(
            fs.readFileSync(
                path.join(manifestDirectory, "manifest.json"),
                "utf-8"
            )
        );

        expect(manifest).toHaveLength(2);
        expect(manifest[1].checksum).toBe("def456");
    });

    it("should throw an error if the backup file does not exist", () => {
        const missingFile = path.join(testDirectory, "missing.dump");

        expect(() =>
            saveManifest(
                missingFile,
                "abc123",
                path.join(testDirectory, "manifest")
            )
        ).toThrow();
    });

    it("should return an empty array when manifest.json does not exist", () => {
        const missingDir = path.join(testDirectory, "no-manifest");
        expect(readManifest(missingDir)).toEqual([]);
    });

    it("should throw a clear error when manifest.json contains malformed JSON", () => {
        const manifestDirectory = path.join(testDirectory, "bad-json");
        fs.mkdirSync(manifestDirectory, { recursive: true });
        fs.writeFileSync(path.join(manifestDirectory, "manifest.json"), "{ invalid json");

        expect(() => readManifest(manifestDirectory)).toThrow("not valid JSON");
        expect(() => saveManifest(backupFile, "abc123", manifestDirectory)).toThrow("not valid JSON");
    });

    it("should throw a clear error when manifest.json is not an array", () => {
        const manifestDirectory = path.join(testDirectory, "not-array");
        fs.mkdirSync(manifestDirectory, { recursive: true });
        fs.writeFileSync(
            path.join(manifestDirectory, "manifest.json"),
            JSON.stringify({ fileName: "backup.dump" })
        );

        expect(() => readManifest(manifestDirectory)).toThrow("JSON array");
        expect(() => saveManifest(backupFile, "abc123", manifestDirectory)).toThrow("JSON array");
    });

    it("should remove an entry from manifest.json", () => {
        const manifestDirectory = path.join(testDirectory, "remove");
        const secondFile = path.join(testDirectory, "second.dump");
        fs.writeFileSync(secondFile, "second backup");

        saveManifest(backupFile, "abc123", manifestDirectory, "db1", "2026-12-27T00:00:00.000Z");
        saveManifest(secondFile, "def456", manifestDirectory, "db1", "2026-12-27T01:00:00.000Z");

        const removed = removeFromManifest("backup.dump", manifestDirectory);
        const manifest = readManifest(manifestDirectory);

        expect(removed).toBe(true);
        expect(manifest).toHaveLength(1);
        expect(manifest[0].fileName).toBe("second.dump");
        expect(removeFromManifest("backup.dump", manifestDirectory)).toBe(false);
    });

    it("should return false when removing from a missing manifest file", () => {
        const missingDir = path.join(testDirectory, "missing-manifest");
        expect(removeFromManifest("backup.dump", missingDir)).toBe(false);
    });
});
