import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { generateChecksum } from "./checksum.js";
import { saveManifest } from "./manifest.js";
import { db, deleteBackupRecord, insertBackup } from "../registry/database.js";
import {
    getBackupDirectory,
    getPgExecutablePath,
    validateRequiredEnv,
} from "../utils/config.js";

function removeFileIfExists(filePath: string): void {
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    } catch {
        // Ignore cleanup errors so the original backup error is preserved.
    }
}

export function createBackup(
    options: {
        database?: DatabaseSync;
        backupDirectory?: string;
        env?: NodeJS.ProcessEnv;
    } = {}
): Promise<{
    fileName: string;
    storagePath: string;
    size: number;
    checksum: string;
}> {
    const database = options.database ?? db;
    const env = options.env ?? process.env;

    return new Promise((resolve, reject) => {
        let pgDumpPath: string;
        let backupDirectory: string;

        try {
            validateRequiredEnv(
                [
                    "PGHOST",
                    "PGPORT",
                    "PGUSER",
                    "PGDATABASE",
                    "PGPASSWORD",
                    "PG_BIN_DIR",
                ],
                env
            );

            pgDumpPath = getPgExecutablePath("pg_dump", env);
            backupDirectory = options.backupDirectory
                ? path.resolve(options.backupDirectory)
                : getBackupDirectory(env);

            fs.mkdirSync(backupDirectory, { recursive: true });
        } catch (error) {
            return reject(error);
        }

        const createdAt = new Date().toISOString();
        const timestamp = createdAt.replace(/[:.]/g, "-");
        const fileName = `postgres-${timestamp}.dump`;
        const backupFile = path.join(backupDirectory, fileName);

        let settled = false;
        let errorOutput = "";

        const fail = (error: unknown) => {
            if (settled) {
                return;
            }
            settled = true;
            removeFileIfExists(backupFile);
            reject(error instanceof Error ? error : new Error(String(error)));
        };

        const pgDump = spawn(
            pgDumpPath,
            [
                "-h", env.PGHOST!,
                "-p", env.PGPORT!,
                "-U", env.PGUSER!,
                "-d", env.PGDATABASE!,
                "-F", "c",
                "-f", backupFile,
            ],
            {
                env: {
                    ...env,
                    PGPASSWORD: env.PGPASSWORD,
                },
            }
        );

        pgDump.stderr?.on("data", (data) => {
            errorOutput += data.toString();
        });

        pgDump.on("error", (error) => {
            fail(new Error(`Failed to start pg_dump: ${error.message}`));
        });

        pgDump.on("close", (code) => {
            if (settled) {
                return;
            }

            if (code !== 0) {
                const details = errorOutput.trim();
                const message = details
                    ? `pg_dump exited with code ${code}: ${details}`
                    : `pg_dump exited with code ${code}.`;
                return fail(new Error(message));
            }

            let insertedInRegistry = false;

            try {
                if (!fs.existsSync(backupFile)) {
                    throw new Error("Backup file was not created.");
                }

                const stats = fs.statSync(backupFile);
                if (stats.size === 0) {
                    throw new Error("Backup file is empty.");
                }

                const checksum = generateChecksum(backupFile);

                insertBackup(
                    {
                        fileName,
                        databaseName: env.PGDATABASE!,
                        createdAt,
                        size: stats.size,
                        checksum,
                        storagePath: backupFile,
                    },
                    database
                );
                insertedInRegistry = true;

                saveManifest(
                    backupFile,
                    checksum,
                    backupDirectory,
                    env.PGDATABASE!,
                    createdAt
                );

                settled = true;

                console.log("Backup created successfully.");
                console.log("File:", fileName);
                console.log("Location:", backupFile);
                console.log("Size:", stats.size, "bytes");
                console.log("SHA-256:", checksum);

                resolve({
                    fileName,
                    storagePath: backupFile,
                    size: stats.size,
                    checksum,
                });
            } catch (error) {
                // Roll back the SQLite row if manifest update fails after insert.
                if (insertedInRegistry) {
                    try {
                        deleteBackupRecord(fileName, database);
                    } catch {
                        // Preserve original error.
                    }
                }
                fail(error);
            }
        });
    });
}
