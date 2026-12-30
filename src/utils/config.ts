import fs from "node:fs";
import path from "node:path";

export function validateRequiredEnv(
    variables: string[],
    env: NodeJS.ProcessEnv = process.env
): void {
    for (const variable of variables) {
        const value = env[variable];
        if (!value || value.trim() === "") {
            throw new Error(`${variable} is not configured in .env`);
        }
    }

    if (variables.includes("PGPORT")) {
        const port = Number(env.PGPORT);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error("PGPORT must be a valid port number (1-65535)");
        }
    }
}

export function getBackupDirectory(env: NodeJS.ProcessEnv = process.env): string {
    return path.resolve(env.BACKUP_DIR?.trim() || "backups");
}

export function getPgExecutablePath(
    toolName: "pg_dump" | "pg_restore",
    env: NodeJS.ProcessEnv = process.env
): string {
    const binDir = env.PG_BIN_DIR?.trim();
    if (!binDir) {
        throw new Error("PG_BIN_DIR is not configured in .env");
    }

    const executableName = process.platform === "win32"
        ? `${toolName}.exe`
        : toolName;

    const executablePath = path.join(binDir, executableName);

    if (!fs.existsSync(executablePath)) {
        throw new Error(`${executableName} not found at: ${executablePath}`);
    }

    return executablePath;
}

export function validateBackupFileName(fileName: string): void {
    const trimmed = fileName.trim();

    if (
        trimmed === "" ||
        trimmed === "." ||
        trimmed === ".." ||
        trimmed !== fileName ||
        trimmed.includes("/") ||
        trimmed.includes("\\") ||
        path.basename(trimmed) !== trimmed
    ) {
        throw new Error(`Invalid backup filename: "${fileName}"`);
    }
}

export function isPathInsideDirectory(filePath: string, directory: string): boolean {
    const resolvedDir = path.resolve(directory);
    const resolvedFile = path.resolve(filePath);
    const relative = path.relative(resolvedDir, resolvedFile);

    return (
        relative !== "" &&
        !relative.startsWith("..") &&
        !path.isAbsolute(relative)
    );
}
