const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const commandRoot = path.join(root, "commands");
const files = [];

function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
    }
}

walk(commandRoot);
files.sort();

let failures = 0;
const registry = new Map();

for (const file of files) {
    const rel = path.relative(root, file);
    const syntax = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (syntax.status !== 0) {
        failures++;
        console.error("\n[SYNTAX ERROR] " + rel + "\n" + (syntax.stderr || syntax.stdout));
        continue;
    }

    try {
        // A placeholder key allows modules that construct the Gemini client at import time to load.
        process.env.GEMINI_KEY = process.env.GEMINI_KEY || "validation-placeholder";
        const exported = require(file);
        const commands = Array.isArray(exported) ? exported : [exported];
        for (const command of commands) {
            if (!command || typeof command === "function" || !command.name) continue; // helper exports are allowed
            if (typeof command.execute !== "function") {
                failures++;
                console.error("[INVALID COMMAND] " + rel + ": " + command.name + " has no execute() function");
                continue;
            }
            const keys = [
                command.name,
                ...(Array.isArray(command.alias) ? command.alias : []),
                ...(Array.isArray(command.aliases) ? command.aliases : [])
            ].filter(Boolean).map(value => String(value).trim().toLowerCase());

            for (const key of keys) {
                if (!key) continue;
                if (registry.has(key) && registry.get(key) !== rel) {
                    failures++;
                    console.error("[DUPLICATE KEY] " + key + " is declared in " + registry.get(key) + " and " + rel);
                } else {
                    registry.set(key, rel);
                }
            }
        }
    } catch (error) {
        failures++;
        console.error("\n[LOAD ERROR] " + rel + "\n" + (error.stack || error.message));
    }
}

console.log("\nChecked " + files.length + " command modules.");
console.log("Registered command/alias keys: " + registry.size);
console.log("Validation failures: " + failures);
process.exit(failures ? 1 : 0);
