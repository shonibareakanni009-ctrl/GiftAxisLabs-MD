const config = require("../../config");
const gemini = require("../../lib/geminiClient");
async function ai(prompt) {
  return (await gemini.generateText(prompt)).trim();
}
module.exports = {
  name: "compliment", alias: ["praise","hype","clap"],
  description: "Generate a unique, genuine AI compliment",
  category: "ai",
  async execute(sock, m, args, reply) {
    const target = args.join(" ") || (m.pushName || "you");
    const mentions = m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    reply(config.msg.wait);
    try {
      const text = await ai("Write one unique, genuine, heartfelt compliment for someone named \"" + target + "\". Make it specific and meaningful, not generic. 2-3 sentences max.");
      if (mentions.length) {
        await sock.sendMessage(m.key.remoteJid, { text: "🌟 *For @" + mentions[0].split("@")[0] + ":*\n\n" + text + config.footer, mentions }, { quoted: m });
      } else {
        reply("🌟 *For " + target + ":*\n\n" + text + config.footer);
      }
    } catch(e) { reply("❌ " + e.message); }
  }
};
