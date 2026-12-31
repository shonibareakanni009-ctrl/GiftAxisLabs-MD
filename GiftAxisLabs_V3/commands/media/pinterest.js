const config = require("../../config");
const axios = require("axios");

module.exports = {
    name: "pinterest",
    alias: ["pin", "pindl"],
    description: "Search Pinterest and optionally show a related Unsplash image",
    async execute(sock, m, args, reply) {
        if (!args.length) {
            return reply("Usage: .pinterest <search term>\nExample: .pinterest aesthetic wallpaper");
        }

        const query = args.join(" ").trim();
        const searchUrl = "https://www.pinterest.com/search/pins/?q=" + encodeURIComponent(query);
        const unsplashKey = process.env.UNSPLASH_KEY;

        try {
            if (unsplashKey) {
                const imageResponse = await axios.get("https://api.unsplash.com/search/photos", {
                    params: { query, per_page: 1 },
                    headers: { Authorization: "Client-ID " + unsplashKey },
                    timeout: 10000
                });
                const imageUrl = imageResponse.data?.results?.[0]?.urls?.regular;
                if (imageUrl) {
                    return sock.sendMessage(m.key.remoteJid, {
                        image: { url: imageUrl },
                        caption: `🖼️ Related visual from Unsplash for: ${query}\n📌 Pinterest search: ${searchUrl}` + config.footer
                    }, { quoted: m });
                }
            }
            return reply(`📌 *Pinterest search: ${query}*\n\n${searchUrl}` + config.footer);
        } catch (error) {
            console.warn("[Pinterest] Optional Unsplash preview failed:", error.message);
            return reply(`📌 *Pinterest search: ${query}*\n\n${searchUrl}` + config.footer);
        }
    }
};
