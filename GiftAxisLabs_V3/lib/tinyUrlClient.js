const axios = require("axios");
const config = require("../config");

async function shortenUrl(longUrl) {
    const token = String(config.tinyUrlToken || process.env.TINYURL_API_TOKEN || "").trim();
    if (!token) {
        const error = new Error("TinyURL API token is not configured. Add TINYURL_API_TOKEN to .env.");
        error.code = "MISSING_TINYURL_TOKEN";
        throw error;
    }

    let parsed;
    try {
        parsed = new URL(longUrl);
    } catch (_) {
        throw new Error("Please provide a valid URL.");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Only http:// and https:// links can be shortened.");
    }

    const response = await axios.post("https://api.tinyurl.com/create", {
        url: parsed.toString()
    }, {
        headers: {
            Authorization: "Bearer " + token,
            Accept: "application/json",
            "Content-Type": "application/json"
        },
        timeout: 15000
    });

    const shortUrl = response.data?.data?.tiny_url || response.data?.data?.url;
    if (!shortUrl || typeof shortUrl !== "string") {
        throw new Error("TinyURL returned an unexpected response.");
    }
    return shortUrl;
}

module.exports = { shortenUrl };
