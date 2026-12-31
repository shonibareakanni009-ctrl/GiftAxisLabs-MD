const config = require("../../config");
const gemini = require("../../lib/geminiClient");
module.exports = {
    name: "mathsolve", alias: ["problem","think"],
    async execute(sock, m, args, reply) {
        if (!args.length) return reply("Usage: .solve <problem or question>\nExample: .solve What is the time complexity of binary search?");
        const problem = args.join(" ");
        try {
            reply("🧠 Thinking...");
            const solution = (await gemini.generateText(`Solve this problem step by step. Be clear and concise:\n\n${problem}`)).trim().slice(0, 3000);
            reply(`🧩 *Solution:*\n\n${solution}` + config.footer);
        } catch(e) { reply("❌ " + e.message); }
    }
};
