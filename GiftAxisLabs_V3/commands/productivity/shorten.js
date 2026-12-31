const config = require("../../config");
const tinyUrl = require("../../lib/tinyUrlClient");

module.exports = {
    name: "quickshorten",
    alias: ["tinyurl", "shortlink"],
    description: "Shorten a URL using TinyURL",
    async execute(sock, m, args, reply) {
        const url = args[0];
        if (!url) {
            return reply("Usage: .shortlink <URL>\nExample: .shortlink https://example.com");
        }
        try {
            const shortUrl = await tinyUrl.shortenUrl(url);
            return reply(
                "┌ ❏ ◆ ⌜🔗 𝗨𝗥𝗟 𝗦𝗛𝗢𝗥𝗧𝗘𝗡𝗘𝗥⌟ ◆\n│\n" +
                `├◆ 🔗 Short: ${shortUrl}\n` +
                `├◆ 📎 Original: ${url.slice(0, 80)}\n` +
                "└ ❏" + config.footer
            );
        } catch (error) {
            if (error.code === "MISSING_TINYURL_TOKEN") {
                return reply("🔗 URL shortening needs a TinyURL API token. Add TINYURL_API_TOKEN to your .env file. Create a free token at https://tinyurl.com/app/dev.");
            }
            console.error("[Quick Shorten] TinyURL request failed:", error.response?.status || "network error", error.message);
            return reply("❌ Could not shorten that URL. Check the link and TinyURL API token, then try again.");
        }
    }
};
