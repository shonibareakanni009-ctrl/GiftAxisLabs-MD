const config = require("../../config");
const gemini = require("../../lib/geminiClient");
async function ai(prompt) {
  return (await gemini.generateText(prompt)).trim();
}
module.exports = {
  name: "roast", alias: ["burn","rekt"],
  description: "Get an AI-generated fun roast (all in good humor)",
  category: "ai",
  async execute(sock, m, args, reply) {
    const target = args.join(" ") || "this chat";
    reply(config.msg.wait);
    try {
      const text = await ai("Write a funny, playful roast about \"" + target + "\" — keep it humorous and light-hearted, NOT mean-spirited or offensive. Max 4 lines. End with a compliment that softens the roast.");
      reply("🔥 *Roast:*\n\n" + text + "\n\n_(All in good fun! 😄)_" + config.footer);
    } catch(e) { reply("❌ " + e.message); }
  }
};
