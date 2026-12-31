const tinyUrl = require("../../lib/tinyUrlClient");
const config = require("../../config");

module.exports = {
    name: "shorten",
    alias: ["short"],
    description: "Shorten a URL using TinyURL",
    async execute(sock, m, args, reply) {
        if (!args[0]) {
            return reply("🔗 *Usage:* .shorten <URL>\n\n_Example: .shorten https://example.com_");
        }
        try {
            const shortUrl = await tinyUrl.shortenUrl(args[0]);
            return reply(`🔗 *Shortened URL:*\n\n${shortUrl}` + config.footer);
        } catch (error) {
            if (error.code === "MISSING_TINYURL_TOKEN") {
                return reply("🔗 URL shortening needs a TinyURL API token. Add TINYURL_API_TOKEN to your .env file. Create a free token at https://tinyurl.com/app/dev.");
            }
            console.error("[Shortener] TinyURL request failed:", error.response?.status || "network error", error.message);
            return reply("❌ Could not shorten that URL. Check the link and TinyURL API token, then try again.");
        }
    }
};
