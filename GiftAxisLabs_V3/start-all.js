const { spawn } = require("child_process");
const config = require("./config");

const bots = [1, 2, 3, 4, 5];
const children = new Map();
let shuttingDown = false;

function startBot(index) {
    if (shuttingDown) return;
    const tokenKey = index === 1 ? "telegramBotToken" : "telegramBotToken" + index;
    if (!config[tokenKey]) {
        console.warn("Skipping Bot " + index + ": " + tokenKey.toUpperCase() + " is not configured.");
        return;
    }

    const port = 2999 + index;
    console.log("Starting Bot " + index + " on port " + port + "...");
    const child = spawn(process.execPath, ["index.js", String(index)], {
        cwd: __dirname,
        env: { ...process.env, PORT: String(port), BOT_INDEX: String(index) },
        stdio: "inherit"
    });
    children.set(index, child);

    child.on("error", (err) => {
        console.error("Bot " + index + " failed to start:", err.message);
    });

    child.on("exit", (code, signal) => {
        if (children.get(index) === child) children.delete(index);
        if (shuttingDown) return;
        console.warn("Bot " + index + " exited (code " + code + ", signal " + (signal || "none") + "). Restarting this bot in 5s...");
        setTimeout(() => startBot(index), 5000);
    });
}

function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log("Received " + signal + "; stopping all bot processes...");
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

const configuredBots = bots.filter(index => !!config[index === 1 ? "telegramBotToken" : "telegramBotToken" + index]);
if (configuredBots.length === 0) {
    console.error("No Telegram bot tokens are configured. Add at least TELEGRAM_BOT_TOKEN to GiftAxisLabs_V3/.env.");
    process.exitCode = 1;
} else {
    console.log("Starting " + configuredBots.length + " configured bot instance(s).");
    for (const index of configuredBots) startBot(index);
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}
