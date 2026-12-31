const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const excluded = new Set(["node_modules", ".git", "public/generated"]);
const files = [];

function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (excluded.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
    }
}

walk(root);
files.sort();
let failures = 0;

for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.status !== 0) {
        failures++;
        console.error("\n[SYNTAX ERROR] " + path.relative(root, file));
        console.error(result.stderr || result.stdout || "Node syntax check failed.");
    }
}

console.log("Checked syntax in " + files.length + " JavaScript files.");
console.log("Syntax failures: " + failures);
process.exit(failures ? 1 : 0);
