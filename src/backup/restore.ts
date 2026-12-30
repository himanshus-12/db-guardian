import { spawn } from "node:child_process";
import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";

import { db, getBackupByFileName } from "../registry/database.js";
import {
    getPgExecutablePath,
    validateBackupFileName,
    validateRequiredEnv,
} from "../utils/config.js";
import { generateChecksum } from "./checksum.js";

export interface RestoreOptions {
    database?: DatabaseSync;
    env?: NodeJS.ProcessEnv;
    confirm?: (details: {
        fileName: string;
        targetDatabase: string;
        host: string;
        port: string;
        isSameAsSource: boolean;
    }) => Promise<boolean>;
}

export async function restoreBackup(
    fileName: string,
    options: RestoreOptions = {}
): Promise<{ fileName: string; targetDatabase: string }> {
    const database = options.database ?? db;
    const env = options.env ?? process.env;

    validateBackupFileName(fileName);

    validateRequiredEnv(
        [
            "PGHOST",
            "PGPORT",
            "PGUSER",
            "PGPASSWORD",
            "PG_BIN_DIR",
            "PGRESTORE_DATABASE",
        ],
        env
    );

    const pgRestorePath = getPgExecutablePath("pg_restore", env);
    const backup = getBackupByFileName(fileName, database);

    if (!backup) {
        throw new Error(`Backup not found in registry: ${fileName}`);
    }

    if (!fs.existsSync(backup.storage_path)) {
        throw new Error(`Backup file not found: ${backup.storage_path}`);
    }

    const stats = fs.statSync(backup.storage_path);
    if (!stats.isFile() || stats.size === 0) {
        throw new Error(`Backup file is invalid or empty: ${backup.storage_path}`);
    }

    const currentChecksum = generateChecksum(backup.storage_path);
    if (currentChecksum !== backup.checksum) {
        throw new Error("Backup integrity check failed! Restore aborted.");
    }

    const targetDatabase = env.PGRESTORE_DATABASE!;
    const isSameAsSource = Boolean(
        env.PGDATABASE && targetDatabase === env.PGDATABASE
    );

    if (options.confirm) {
        const approved = await options.confirm({
            fileName,
            targetDatabase,
            host: env.PGHOST!,
            port: env.PGPORT!,
            isSameAsSource,
        });

        if (!approved) {
            throw new Error("Restore cancelled by user.");
        }
    }

    console.log("Backup integrity verified. Starting restore...");

    return new Promise((resolve, reject) => {
        let settled = false;
        let errorOutput = "";

        const fail = (error: unknown) => {
            if (settled) {
                return;
            }
            settled = true;
            reject(error instanceof Error ? error : new Error(String(error)));
        };

        const pgRestore = spawn(
            pgRestorePath,
            [
                "-h", env.PGHOST!,
                "-p", env.PGPORT!,
                "-U", env.PGUSER!,
                "-d", targetDatabase,
                "--no-owner",
                backup.storage_path,
            ],
            {
                env: {
                    ...env,
                    PGPASSWORD: env.PGPASSWORD,
                },
            }
        );

        pgRestore.stderr?.on("data", (data) => {
            errorOutput += data.toString();
        });

        pgRestore.on("error", (error) => {
            fail(new Error(`Failed to start pg_restore: ${error.message}`));
        });

        pgRestore.on("close", (code) => {
            if (settled) {
                return;
            }

            if (code !== 0) {
                const details = errorOutput.trim();
                const message = details
                    ? `pg_restore exited with code ${code}: ${details}`
                    : `pg_restore exited with code ${code}.`;
                return fail(new Error(message));
            }

            settled = true;
            console.log("Database restored successfully.");
            console.log("File:", fileName);
            console.log("Target database:", targetDatabase);

            resolve({ fileName, targetDatabase });
        });
    });
}
