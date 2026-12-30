# DB Guardian

A local-first PostgreSQL backup and recovery CLI utility built with Node.js, TypeScript, `pg_dump`, `pg_restore`, SQLite (`node:sqlite`), and SHA-256 checksum verification.

---

## 1. Project Overview

DB Guardian automates creating, tracking, verifying, restoring, and deleting local PostgreSQL backups from the command line. Every backup is stored in PostgreSQL's custom archive format (`.dump`), fingerprinted with a SHA-256 checksum, and tracked in both a local SQLite registry and a JSON manifest file.

## 2. Problem Statement

Taking manual PostgreSQL backups makes it easy to lose track of dump files, accidentally restore corrupted or incomplete archives, or forget which database a backup belongs to. DB Guardian solves this by wrapping `pg_dump` and `pg_restore` with:

- Consistent metadata tracking (filename, database, timestamp, size, checksum, path).
- Automatic cleanup if a backup fails or produces an empty file.
- Integrity verification before restoring.
- Path-safety checks before deleting backup files.
- Explicit confirmation before restoring into a target database.

## 3. Features

- Test PostgreSQL database connectivity (`db test`).
- Create custom-format PostgreSQL backups via `pg_dump`.
- Generate SHA-256 checksums for every completed backup.
- Automatically remove incomplete or 0-byte backup files on failure.
- Store backup metadata in a local SQLite registry (`data/db-guardian.sqlite`).
- Maintain a synchronized JSON manifest (`backups/manifest.json` or inside `BACKUP_DIR`).
- Roll back SQLite metadata if the manifest update fails during backup.
- List all backups sorted newest-first.
- View detailed metadata for a single backup.
- Verify backup integrity and detect missing or corrupted dump files.
- Restore verified backups into `PGRESTORE_DATABASE` with explicit confirmation (`--yes` for non-interactive use).
- Delete backups safely (checks that the path stays inside `BACKUP_DIR`, and updates both SQLite and `manifest.json`).
- Migrate existing `manifest.json` records into SQLite atomically (`src/registry/migrate.ts`).

## 4. Technology Stack

- **Runtime:** Node.js (with built-in `node:sqlite`, `node:crypto`, `node:fs`, `node:child_process`, `node:readline/promises`)
- **Language:** TypeScript (ES modules, `NodeNext`)
- **Database Tools:** PostgreSQL, `pg_dump`, `pg_restore`, `pg`
- **CLI Framework:** Commander
- **Configuration:** `dotenv`
- **Testing:** Vitest

## 5. Architecture Overview

DB Guardian follows a simple layered CLI design:

```text
User (CLI)
   │
   ▼
src/index.ts (Commander CLI)
   │
   ├── src/cli/commands/db.ts ──► src/database/testConnection.ts ──► src/database/pool.ts (pg)
   │
   └── src/backup/
          ├── backup.ts   ──► spawns pg_dump ──► checksum.ts ──► registry/database.ts (SQLite)
          │                                                  └── manifest.ts (JSON)
          ├── verify.ts   ──► registry/database.ts + checksum.ts
          ├── restore.ts  ──► verify checksum + confirm ──► spawns pg_restore
          ├── list.ts     ──► registry/database.ts
          ├── info.ts     ──► registry/database.ts
          └── delete.ts   ──► path check ──► fs.unlink ──► registry/database.ts + manifest.ts
```

Shared environment validation, executable lookup, filename validation, and directory-containment helpers live in `src/utils/config.ts`.

## 6. Project Folder Structure

```text
db-guardian/
├── backups/                  # Local .dump files and manifest.json (gitignored)
├── data/                     # Local SQLite database db-guardian.sqlite (gitignored)
├── dist/                     # Compiled JavaScript output (gitignored)
├── src/
│   ├── backup/
│   │   ├── backup.ts         # Create backup via pg_dump with cleanup & rollback
│   │   ├── backup.test.ts
│   │   ├── checksum.ts       # SHA-256 checksum calculation
│   │   ├── checksum.test.ts
│   │   ├── delete.ts         # Safe delete across disk, SQLite, and manifest
│   │   ├── delete.test.ts
│   │   ├── info.ts           # Display metadata for one backup
│   │   ├── list.ts           # List all registered backups
│   │   ├── manifest.ts       # Read, append, and remove entries in manifest.json
│   │   ├── manifest.test.ts
│   │   ├── restore.ts        # Integrity-checked restore via pg_restore
│   │   ├── restore.test.ts
│   │   ├── verify.ts         # Verify backup file exists and matches SHA-256
│   │   └── verify.test.ts
│   ├── cli/
│   │   ├── commands/
│   │   │   └── db.ts         # `db test` subcommand
│   │   └── cli.test.ts
│   ├── database/
│   │   ├── pool.ts           # PostgreSQL Pool factory using env variables
│   │   └── testConnection.ts # Connectivity check
│   ├── registry/
│   │   ├── check.ts          # Quick script to print registry rows
│   │   ├── database.ts       # SQLite schema initialization and CRUD helpers
│   │   ├── database.test.ts
│   │   └── migrate.ts        # One-time migration script from manifest.json
│   ├── utils/
│   │   ├── config.ts         # Env, executable, filename, and path helpers
│   │   └── config.test.ts
│   └── index.ts              # CLI entry point
├── .env.example              # Placeholder environment configuration
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

## 7. Installation Instructions

1. Clone or open the project folder:
   ```bash
   cd db-guardian
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build TypeScript output:
   ```bash
   npm run build
   ```

## 8. PostgreSQL Prerequisites

- A running PostgreSQL server.
- PostgreSQL client utilities (`pg_dump` and `pg_restore`) installed locally.
  - On Windows, these are typically inside `C:\Program Files\PostgreSQL\<version>\bin`.
  - On macOS/Linux, they are typically inside `/usr/bin` or your PostgreSQL installation's `bin` directory.
- A target database created in advance before running `restore`.

## 9. Environment Configuration

Copy `.env.example` to `.env` and fill in your local values (never commit `.env`):

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=your_database
PGUSER=your_username
PGPASSWORD=your_password

PGRESTORE_DATABASE=your_restore_database

PG_BIN_DIR=C:\Program Files\PostgreSQL\19\bin
BACKUP_DIR=backups
```

| Variable | Required For | Description |
| --- | --- | --- |
| `PGHOST` | `db test`, `backup`, `restore` | PostgreSQL server host |
| `PGPORT` | `db test`, `backup`, `restore` | PostgreSQL server port (`1`–`65535`) |
| `PGDATABASE` | `db test`, `backup` | Source database to back up |
| `PGUSER` | `db test`, `backup`, `restore` | PostgreSQL username |
| `PGPASSWORD` | `db test`, `backup`, `restore` | PostgreSQL password (passed via env, never printed) |
| `PGRESTORE_DATABASE` | `restore` | Target database for restores |
| `PG_BIN_DIR` | `backup`, `restore` | Directory containing `pg_dump` and `pg_restore` |
| `BACKUP_DIR` | Optional (default: `backups`) | Local folder for `.dump` files and `manifest.json` |

## 10. How to Run the Project

Run the compiled CLI:

```bash
node dist/index.js --help
```

Or via npm:

```bash
npm start -- --help
```

During development with TypeScript directly:

```bash
npm run dev
```

Note: On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

## 11. CLI Commands and Examples

Show help:

```bash
node dist/index.js --help
```

Test PostgreSQL connection:

```bash
node dist/index.js db test
```

Create a backup:

```bash
node dist/index.js backup
```

List all backups:

```bash
node dist/index.js list
```

Show metadata for one backup:

```bash
node dist/index.js info postgres-2026-12-27T09-24-23-921Z.dump
```

Verify backup integrity:

```bash
node dist/index.js verify postgres-2026-12-27T09-24-23-921Z.dump
```

Restore a backup (interactive confirmation prompt):

```bash
node dist/index.js restore postgres-2026-12-27T09-24-23-921Z.dump
```

Restore a backup non-interactively (explicit confirmation flag):

```bash
node dist/index.js restore postgres-2026-12-27T09-24-23-921Z.dump --yes
```

Delete a backup (removes `.dump` file, SQLite entry, and `manifest.json` entry):

```bash
node dist/index.js delete postgres-2026-12-27T09-24-23-921Z.dump
```

All commands exit with a non-zero exit code (`1`) when validation or execution fails.

## 12. Backup Workflow

1. Validate required environment variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, `PGPASSWORD`, `PG_BIN_DIR`) and confirm `PGPORT` is a valid port number.
2. Confirm `pg_dump` (`pg_dump.exe` on Windows) exists inside `PG_BIN_DIR`.
3. Create `BACKUP_DIR` if it does not exist.
4. Generate a timestamped filename (`postgres-<ISO-timestamp>.dump`).
5. Spawn `pg_dump -F c -f <file>` with `PGPASSWORD` passed through the child process environment (never as a CLI argument).
6. If `pg_dump` fails to start, exits non-zero, fails to create the file, or creates a 0-byte file, delete the incomplete file and fail.
7. Calculate the SHA-256 checksum of the completed `.dump` file.
8. Insert backup metadata into SQLite (`data/db-guardian.sqlite`).
9. Append matching metadata to `<BACKUP_DIR>/manifest.json`. If the manifest write fails, roll back the SQLite entry and delete the backup file so no misleading metadata remains.

## 13. Verification Workflow

1. Reject invalid or path-traversal filenames.
2. Look up the backup record in SQLite.
3. Confirm the file exists on disk, is a regular file, and is non-empty.
4. Recompute its SHA-256 checksum.
5. Compare the current checksum against the stored checksum.
6. Exit `0` on match, or exit `1` with a clear error message if missing, empty, or corrupted.

## 14. Restore Workflow

1. Reject invalid or path-traversal filenames.
2. Validate required environment variables (including `PGRESTORE_DATABASE`) and confirm `pg_restore` exists inside `PG_BIN_DIR`.
3. Look up the backup in SQLite, verify the file exists and is non-empty, and verify its SHA-256 checksum matches the stored checksum.
4. Require explicit confirmation before running `pg_restore` (interactive prompt on TTY, or `--yes` flag for non-interactive usage). Displays a warning if `PGRESTORE_DATABASE` matches `PGDATABASE`.
5. Spawn `pg_restore --no-owner -d <PGRESTORE_DATABASE> <file>` with `PGPASSWORD` passed via environment.
6. Report success only when `pg_restore` exits with code `0`; otherwise reject with a clear error message.

## 15. Testing Instructions

Run the automated test suite:

```bash
npm test
```

Run TypeScript type checking:

```bash
npx tsc --noEmit
```

Build the compiled output:

```bash
npm run build
```

All automated tests use temporary directories, temporary SQLite databases, placeholder credentials, and mocked child processes. They never touch real backup files, real SQLite data, or live PostgreSQL databases.

## 16. Limitations and Future Improvements

- **Local-only storage:** Backups are stored only on the local filesystem. Offsite replication is intentionally out of scope for this version.
- **In-memory checksum calculation:** `generateChecksum` uses `fs.readFileSync`, which is simple and fast for small/medium databases, but streaming with `fs.createReadStream` would handle multi-gigabyte dumps with lower memory usage.
- **Manual scheduling:** Backups are run on demand via the CLI rather than on an automated cron/scheduler.
- **No retention policy:** Old backups must currently be deleted manually with `delete`.
- **Single-file manifest:** `manifest.json` is kept alongside SQLite for readability and migration, so large backup histories would benefit from relying solely on SQLite or using atomic temp-file writes for `manifest.json`.
- **Restore flags:** `pg_restore` runs without `--clean` or `--create` to avoid unexpected destructive drops; restoring over an already populated schema may report existing-object errors from PostgreSQL.
- **Database integration tests:** Automated tests mock `pg_dump` and `pg_restore` so no live PostgreSQL instance is required in CI or local unit testing.
