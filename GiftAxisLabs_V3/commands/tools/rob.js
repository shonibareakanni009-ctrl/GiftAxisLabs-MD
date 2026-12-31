const fs = require("fs-extra");
const path = require("path");

module.exports = {
    name: "rob",
    alias: ["steal"],
    description: "Attempt to rob a mentioned player",
    category: "tools",
    async execute(sock, m, args, reply) {
        const mentioned = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
        const userId = m.key.participant || m.key.remoteJid;
        if (!mentioned) return reply("Usage: .rob @user — mention the player you want to rob.");
        if (mentioned === userId) return reply("You cannot rob yourself.");
        if (mentioned.endsWith("@g.us") || mentioned.endsWith("@broadcast")) return reply("Choose a real player.");

        const dbPath = path.join(__dirname, "../../data/economy.json");
        await fs.ensureFile(dbPath);
        const db = await fs.readJson(dbPath).catch(() => ({}));
        if (!db[userId]) db[userId] = { balance: 0 };
        if (!db[mentioned]) db[mentioned] = { balance: 0 };
        if ((db[mentioned].balance || 0) < 10) return reply("That player does not have enough wallet balance to rob.");

        const success = Math.random() < 0.4;
        if (success) {
            const stolen = Math.min(db[mentioned].balance, Math.max(10, Math.floor(db[mentioned].balance * 0.2)), 200);
            db[mentioned].balance -= stolen;
            db[userId].balance = (db[userId].balance || 0) + stolen;
            await fs.writeJson(dbPath, db);
            return reply("🦹 Robbery successful! You stole $" + stolen + " from @" + mentioned.split("@")[0] +
                ".\n💳 Your balance: $" + db[userId].balance, { mentions: [mentioned] });
        }

        const fine = Math.min(db[userId].balance || 0, Math.floor(Math.random() * 50) + 20);
        db[userId].balance = (db[userId].balance || 0) - fine;
        await fs.writeJson(dbPath, db);
        return reply("🚔 You were caught. Fine: $" + fine + "\n💳 Your balance: $" + db[userId].balance);
    }
};
