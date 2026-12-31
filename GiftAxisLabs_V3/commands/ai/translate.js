const gemini = require("../../lib/geminiClient");
const config = require("../../config");
module.exports = {
    name: "translate",
    async execute(sock, m, args, reply) {
        if(!config.geminiKey) return reply("❌ API Key missing in config.js");
        if(!args[0]) return reply("📝 Please provide a query.");
        reply(config.msg.wait);
        try {
            const text = await gemini.generateText(args.join(" "));
            reply(`🤖 *GIFT AI*:\n\n${text}`);
        } catch (e) { console.error("AI Error:", e.message); reply("❌ AI Error: " + (e.message || "Unknown error")); }
    }
};
