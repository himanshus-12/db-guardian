import fs from "fs";
import crypto from "crypto";

export function generateChecksum(filePath: string): string {
    const fileBuffer = fs.readFileSync(filePath);

    const hash = crypto
        .createHash("sha256")
        .update(fileBuffer)
        .digest("hex");

    return hash;
}