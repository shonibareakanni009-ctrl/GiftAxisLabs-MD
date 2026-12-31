const config = require("../../config");
const gemini = require("../../lib/geminiClient");
async function ai(prompt) {
  return (await gemini.generateText(prompt)).trim();
}
module.exports = {
  name: "debate", alias: ["bothsides","argue"],
  description: "AI argues both sides of any topic",
  category: "ai",
  async execute(sock, m, args, reply) {
    if (!args.length) return reply("Usage: .debate <topic>\nExample: .debate Python vs JavaScript\n.debate Should AI replace programmers?");
    const topic = args.join(" ");
    reply(config.msg.wait);
    try {
      const text = await ai("Debate the topic: \"" + topic + "\"\n\nGive 3 strong arguments FOR and 3 strong arguments AGAINST. Be concise, balanced, and insightful. Format:\n\nFOR:\n1. ...\n2. ...\n3. ...\n\nAGAINST:\n1. ...\n2. ...\n3. ...\n\nVERDICT: (1 sentence balanced conclusion)");
      reply("⚔️ *Debate: " + topic + "*\n\n" + text + config.footer);
    } catch(e) { reply("❌ " + e.message); }
  }
};
