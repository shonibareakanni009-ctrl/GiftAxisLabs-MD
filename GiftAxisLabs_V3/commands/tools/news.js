const axios = require("axios");
const config = require("../../config");

module.exports = {
    name: "news",
    description: "Search recent news by topic using NewsData.io",
    async execute(sock, m, args, reply) {
        const apiKey = config.newsDataApiKey || process.env.NEWS_DATA_API_KEY;
        if (!apiKey) {
            return reply("📰 News search needs a NewsData.io API key. Add NEWS_DATA_API_KEY to your .env file, then restart the bot.");
        }

        const topic = args.join(" ").trim() || "technology";
        try {
            const response = await axios.get("https://newsdata.io/api/2/news", {
                params: { q: topic, language: "en" },
                headers: { "X-ACCESS-KEY": apiKey },
                timeout: 15000
            });

            const articles = Array.isArray(response.data?.results) ? response.data.results : [];
            if (!articles.length) {
                return reply("📰 No news found for that topic. Try a broader search term.");
            }

            const lines = articles.slice(0, 5).map((article, index) => {
                const title = String(article.title || "Untitled article").trim();
                const url = article.link || article.url || "";
                const source = article.source_name || article.source_id || "";
                return `${index + 1}. *${title}*${source ? `\n   Source: ${source}` : ""}${url ? `\n   ${url}` : ""}`;
            });

            return reply(`📰 *Latest News: ${topic}*\n\n` + lines.join("\n\n"));
        } catch (error) {
            const status = error.response?.status;
            const apiMessage = error.response?.data?.results?.message || error.response?.data?.message;
            console.error("[News] NewsData.io request failed:", status || "network error", apiMessage || error.message);

            if (status === 403) {
                return reply("📰 NewsData.io rejected the API key. Check NEWS_DATA_API_KEY in your .env file.");
            }
            if (status === 429) {
                return reply("📰 The news API rate limit has been reached. Please try again later.");
            }
            return reply("📰 *News service temporarily unavailable.* Please try again later.");
        }
    }
};
