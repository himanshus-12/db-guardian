import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../index.js";

describe("CLI argument validation", () => {
    let originalExitCode: typeof process.exitCode;

    beforeEach(() => {
        originalExitCode = process.exitCode;
        process.exitCode = undefined;
    });

    afterEach(() => {
        process.exitCode = originalExitCode;
        vi.restoreAllMocks();
    });

    function buildSilentProgram() {
        const program = createProgram();
        const applyOverrides = (command: ReturnType<typeof createProgram>) => {
            command.exitOverride();
            command.configureOutput({
                writeOut: () => {},
                writeErr: () => {},
            });
            for (const subcommand of command.commands) {
                applyOverrides(subcommand);
            }
        };
        applyOverrides(program);
        return program;
    }

    it("registers all expected commands", () => {
        const program = buildSilentProgram();
        const commandNames = program.commands.map((command) => command.name());

        expect(commandNames).toEqual(
            expect.arrayContaining([
                "db",
                "backup",
                "verify",
                "restore",
                "list",
                "info",
                "delete",
            ])
        );
    });

    it("documents the --yes option on restore", () => {
        const program = buildSilentProgram();
        const restoreCmd = program.commands.find((c) => c.name() === "restore");

        expect(restoreCmd).toBeDefined();
        expect(restoreCmd!.helpInformation()).toContain("--yes");
    });

    it("fails when required <fileName> argument is missing", async () => {
        for (const cmd of ["verify", "restore", "info", "delete"]) {
            const program = buildSilentProgram();
            await expect(
                program.parseAsync(["node", "dbguardian", cmd])
            ).rejects.toThrow(/missing required argument/i);
        }
    });

    it("fails on unknown commands", async () => {
        const program = buildSilentProgram();

        await expect(
            program.parseAsync(["node", "dbguardian", "unknown-command"])
        ).rejects.toThrow(/unknown command/i);
    });

    it("sets non-zero exitCode on invalid filename for verify, info, and delete", async () => {
        const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

        for (const cmd of ["verify", "info", "delete"]) {
            process.exitCode = undefined;
            const program = buildSilentProgram();
            await program.parseAsync(["node", "dbguardian", cmd, "../bad.dump"]);

            expect(process.exitCode).toBe(1);
        }

        expect(errSpy).toHaveBeenCalledTimes(3);
    });
});
