# DB Guardian

**A PostgreSQL Backup and Recovery CLI built with Node.js, TypeScript, and SQLite.**

DB Guardian is a command-line utility designed to simplify PostgreSQL database backup management. It allows users to create backups, track backup metadata, verify file integrity, restore databases, and safely delete old backups.

It combines PostgreSQL's native backup utilities with a local SQLite registry, JSON manifest, and SHA-256 checksum verification.

## Features

- **Database Connection Test:** Check connectivity to your PostgreSQL database.
- **Create Backups:** Generate PostgreSQL backups using `pg_dump` in custom archive format.
- **Backup Registry:** Store backup metadata in a local SQLite database.
- **JSON Manifest:** Maintain a human-readable record of backup information.
- **List Backups:** View all registered backups.
- **Backup Information:** Inspect individual backup metadata.
- **Checksum Verification:** Use SHA-256 to detect unexpected backup file modifications.
- **Database Restore:** Restore verified backups using `pg_restore`.
- **Safe Deletion:** Delete backup files and synchronize their registry records.
- **Configuration Validation:** Validate required environment variables and paths.

## Tech Stack

| Technology   | Purpose                        |
| ------------ | ------------------------------ |
| Node.js      | Runtime environment            |
| TypeScript   | Application development        |
| PostgreSQL   | Database system                |
| `pg`         | PostgreSQL connectivity        |
| `pg_dump`    | Database backup                |
| `pg_restore` | Database restoration           |
| SQLite       | Local backup metadata registry |
| Commander    | CLI command handling           |
| dotenv       | Environment configuration      |
| SHA-256      | Backup integrity verification  |
| Vitest       | Automated testing              |

## Architecture

DB Guardian follows a simple local-first architecture:

1. The CLI receives commands from the user.
2. PostgreSQL connectivity is handled through the `pg` package.
3. `pg_dump` generates custom-format database archives.
4. SHA-256 generates a checksum for each backup.
5. Backup metadata is stored in SQLite and synchronized with a JSON manifest.
6. Verification checks the backup against its recorded checksum.
7. Restore verifies the archive before passing it to `pg_restore`.

### Storage Structure

```text
db-guardian/
├── backups/
│   ├── postgres-timestamp.dump
│   └── manifest.json
│
├── data/
│   └── db-guardian.sqlite
│
└── src/
    ├── backup/
    ├── cli/
    ├── database/
    ├── registry/
    ├── utils/
    └── index.ts
```

## Prerequisites

Before installing, make sure you have:

- Node.js 22.5 or later.
- npm.
- PostgreSQL installed and running.
- PostgreSQL command-line utilities (`pg_dump` and `pg_restore`).
- A PostgreSQL user with the required database permissions.

Check your installations:

```bash
node --version
npm --version
```

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/himanshus-12/db-guardian.git
cd db-guardian
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file.

**Windows CMD:**

```cmd
copy .env.example .env
```

**Linux/macOS:**

```bash
cp .env.example .env
```

### 4. Configure PostgreSQL

Open `.env` and provide your database configuration:

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=your_source_database
PGUSER=your_postgres_username
PGPASSWORD=your_postgres_password

PGRESTORE_DATABASE=your_restore_database

PG_BIN_DIR=C:\Program Files\PostgreSQL\19\bin
BACKUP_DIR=backups
```

Replace the example values with your actual configuration.

**Important:**

- `PGDATABASE` specifies the source database used for backups.
- `PGRESTORE_DATABASE` specifies the destination database used during restoration.
- The destination database must already exist.
- `PG_BIN_DIR` must point to the PostgreSQL `bin` directory containing `pg_dump` and `pg_restore`.

### 5. Build the project

```bash
npm run build
```

### 6. Check the CLI

```bash
npm start -- --help
```

## CLI Commands

DB Guardian provides the following commands.

| Command              | Description                  |
| -------------------- | ---------------------------- |
| `db test`            | Test PostgreSQL connectivity |
| `backup`             | Create a new database backup |
| `list`               | List registered backups      |
| `info <fileName>`    | Display backup information   |
| `verify <fileName>`  | Verify backup integrity      |
| `restore <fileName>` | Restore a backup             |
| `delete <fileName>`  | Delete a backup              |

### 1. Test database connection

```bash
npm start -- db test
```

Checks the PostgreSQL connection using the configured environment variables.

### 2. Create a backup

```bash
npm start -- backup
```

Creates a timestamped `.dump` file in the configured backup directory and registers its metadata.

### 3. List backups

```bash
npm start -- list
```

Displays all registered backups.

### 4. View backup information

```bash
npm start -- info postgres-timestamp.dump
```

Displays the metadata associated with a specific backup.

### 5. Verify backup integrity

```bash
npm start -- verify postgres-timestamp.dump
```

Calculates the current SHA-256 checksum and compares it with the stored checksum.

If the values do not match, verification fails.

### 6. Restore a database

```bash
npm start -- restore postgres-timestamp.dump
```

Verifies the backup before restoration and asks for confirmation.

For an explicitly approved non-interactive restore:

```bash
npm start -- restore postgres-timestamp.dump --yes
```

The destination database must already exist. Review the destination carefully before confirming.

### 7. Delete a backup

```bash
npm start -- delete postgres-timestamp.dump
```

Deletes the selected backup and removes its associated metadata from SQLite and the JSON manifest.

## Backup Integrity

DB Guardian uses SHA-256 hashing to detect unexpected modifications to backup files.

The verification process:

1. Retrieves the backup metadata from SQLite.
2. Checks whether the backup file exists and is non-empty.
3. Calculates a new SHA-256 checksum.
4. Compares it with the checksum stored during backup creation.
5. Reports whether verification succeeds or fails.

This helps detect accidental corruption or unexpected file modifications before restoration.

**Note:** A checksum is an integrity check, not encryption. It does not independently guarantee that a backup can be restored successfully.

## Testing

Run the automated test suite:

```bash
npm test
```

Run TypeScript type checking:

```bash
npx tsc --noEmit
```

Build the application:

```bash
npm run build
```

The project uses Vitest for automated testing.

## Current Limitations

DB Guardian currently focuses on local PostgreSQL backup management.

- Backups are stored locally.
- There is no automated backup scheduler.
- There is no automatic backup retention policy.
- Restore requires an existing destination database.
- There is no cloud storage or remote replication.
- Automated tests do not replace testing restoration against a real PostgreSQL server.

## Security Considerations

- Never commit your `.env` file.
- Never expose database credentials in source code.
- Keep database backup files private because they may contain sensitive information.
- Carefully verify the destination before restoring.
- Do not restore an archive that fails checksum verification.

## Future Improvements

Potential future enhancements include:

- Automated backup scheduling.
- Configurable backup retention policies.
- Streaming checksum calculation for large archives.
- More comprehensive end-to-end recovery testing.
- Improved backup reporting and operational logging.
