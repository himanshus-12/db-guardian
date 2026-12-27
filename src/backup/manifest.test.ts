
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import { saveManifest } from "./manifest.js";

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
});
