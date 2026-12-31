const axios = require("axios");

const fallbackQuotes = [
    { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
    { text: "Innovation distinguishes between a leader and a follower.", author: "Steve Jobs" },
    { text: "Stay hungry, stay foolish.", author: "Steve Jobs" },
    { text: "Life is what happens when you're busy making other plans.", author: "John Lennon" },
    { text: "The future belongs to those who believe in the beauty of their dreams.", author: "Eleanor Roosevelt" }
];

module.exports = {
    name: "quote",
    alias: ["quotes", "inspire"],
    async execute(sock, m, args, reply) {
        try {
            // Quotable deprecated /random in favour of /quotes/random.
            const response = await axios.get("https://api.quotable.io/quotes/random", {
                timeout: 10000,
                params: { limit: 1 }
            });
            const quote = Array.isArray(response.data) ? response.data[0] : null;
            if (!quote?.content) throw new Error("Quote API returned an unexpected response.");
            return reply(`💬 *Quote:*\n\n"${quote.content}"\n\n— *${quote.author || "Unknown"}*`);
        } catch (error) {
            console.warn("[Quote] Quotable request failed:", error.message);
            const quote = fallbackQuotes[Math.floor(Math.random() * fallbackQuotes.length)];
            return reply(`💬 *Quote:*\n\n"${quote.text}"\n\n— *${quote.author}*`);
        }
    }
};
