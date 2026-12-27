
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import { generateChecksum } from "./checksum.js";

describe("generateChecksum", () => {
    let testDirectory: string;

    beforeEach(() => {
        testDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "db-guardian-test-")
        );
    });

    afterEach(() => {
        fs.rmSync(testDirectory, {
            recursive: true,
            force: true
        });
    });

    it("should generate a SHA-256 checksum", () => {
        const filePath = path.join(testDirectory, "backup.dump");

        fs.writeFileSync(filePath, "test backup data");

        const checksum = generateChecksum(filePath);

        expect(checksum).toMatch(/^[a-f0-9]{64}$/);
    });

    it("should generate identical checksums for identical files", () => {
        const file1 = path.join(testDirectory, "backup1.dump");
        const file2 = path.join(testDirectory, "backup2.dump");

        fs.writeFileSync(file1, "same backup data");
        fs.writeFileSync(file2, "same backup data");

        expect(generateChecksum(file1))
            .toBe(generateChecksum(file2));
    });

    it("should generate different checksums for modified files", () => {
        const filePath = path.join(testDirectory, "backup.dump");

        fs.writeFileSync(filePath, "original backup");

        const originalChecksum = generateChecksum(filePath);

        fs.writeFileSync(filePath, "modified backup");

        const modifiedChecksum = generateChecksum(filePath);

        expect(modifiedChecksum).not.toBe(originalChecksum);
    });

    it("should throw an error when the file does not exist", () => {
        const missingFile = path.join(testDirectory, "missing.dump");

        expect(() => generateChecksum(missingFile)).toThrow();
    });
});
