const { spawn } = require("child_process");

const bots = [1, 2, 3, 4, 5];
const children = new Map();
let shuttingDown = false;

function startBot(index, attempt = 0) {
    if (shuttingDown) return;
    const port = 2999 + index;
    console.log(`🚀 Starting Bot ${index} on port ${port}...`);

    const child = spawn(process.execPath, ["index.js", String(index)], {
        cwd: __dirname,
        env: { ...process.env, PORT: String(port), BOT_INDEX: String(index) },
        stdio: "inherit"
    });
    children.set(index, child);

    child.on("error", (err) => {
        console.error(`❌ Bot ${index} failed to start:`, err.message);
    });

    child.on("exit", (code, signal) => {
        if (children.get(index) === child) children.delete(index);
        if (shuttingDown) return;
        console.warn(`⚠️ Bot ${index} exited (code ${code}, signal ${signal || "none"}). Restarting only this bot in 5s...`);
        setTimeout(() => startBot(index, attempt + 1), 5000);
    });
}

function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; stopping all bot processes...`);
    for (const child of children.values()) {
        try { child.kill("SIGTERM"); } catch (_) {}
    }
    setTimeout(() => {
        for (const child of children.values()) {
            try { child.kill("SIGKILL"); } catch (_) {}
        }
        process.exit(0);
    }, 5000).unref();
}

for (const index of bots) startBot(index);
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
