"use strict";

const { GoogleGenAI } = require("@google/genai");
const config = require("../config");

let client;

function getClient() {
    const configuredKey = config.geminiKey;
    const apiKey = (configuredKey && !/^YOUR_/i.test(configuredKey) ? configuredKey : null)
        || process.env.GEMINI_API_KEY
        || process.env.GOOGLE_API_KEY
        || process.env.GEMINI_KEY;
    if (!apiKey || /^YOUR_/i.test(apiKey)) {
        throw new Error("Gemini API key is missing. Set geminiKey in config.js or GEMINI_API_KEY in your environment.");
    }
    if (!client) client = new GoogleGenAI({ apiKey });
    return client;
}

/** Generate one response using Google's recommended Interactions API. */
async function generateText(prompt, options = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) {
        throw new TypeError("Gemini prompt must be a non-empty string.");
    }

    const configuredModel = process.env.GEMINI_MODEL || config.geminiModel;
    // gemini-2.0-flash was retired; transparently move old config files to the current default.
    const model = options.model || (configuredModel && configuredModel !== "gemini-2.0-flash" ? configuredModel : "gemini-4-hydrogen");
    const request = {
        model,
        input: prompt,
        // These bot requests are independent; do not retain chat history server-side.
        store: false
    };

    if (options.systemInstruction) request.system_instruction = options.systemInstruction;
    if (options.json) {
        request.response_format = { type: "text", mime_type: "application/json" };
    }

    const interaction = await getClient().interactions.create(request);
    const text = interaction.output_text;
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Gemini returned an empty text response.");
    }
    return text.trim();
}

module.exports = { generateText };
