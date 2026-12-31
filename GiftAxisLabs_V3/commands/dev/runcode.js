const fileServer = require("../../lib/fileServer");
const config = require("../../config");
const axios = require("axios");

const LANGS = {
  js: "javascript", javascript: "javascript", py: "python", python: "python",
  ts: "typescript", rb: "ruby", ruby: "ruby", go: "go", rs: "rust", rust: "rust",
  cpp: "c++", c: "c", java: "java", php: "php", cs: "csharp", swift: "swift",
  kt: "kotlin", kotlin: "kotlin", sh: "bash", bash: "bash", r: "r",
  lua: "lua", perl: "perl", scala: "scala", haskell: "haskell", elixir: "elixir"
};

module.exports = {
  name: "run", alias: ["exec", "runcode"],
  description: "Run code using a configured Piston API server",
  category: "dev",
  async execute(sock, m, args, reply) {
    const lang = LANGS[(args[0] || "").toLowerCase()];
    const code = args.slice(1).join(" ").replace(/```/g, "").trim()
      || m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation;

    if (!lang || !code) {
      return reply(
        "Usage: .run <language> <code>\nExample: .run js console.log('Hello!')\n\n" +
        "Supported: js, py, go, rust, cpp, c, java, php, rb, ts, cs, swift, kt, sh, lua, perl, r, scala, haskell, elixir"
      );
    }

    const configuredUrl = String(config.pistonApiUrl || process.env.PISTON_API_URL || "").trim();
    if (!configuredUrl) {
      return reply(
        "⚙️ Code execution is currently disabled. The public Piston API now requires authorization.\n\n" +
        "To enable .run, set PISTON_API_URL to the base URL of your own Piston server, then restart GiftAxis MD.\n" +
        "Piston setup: https://github.com/engineer-man/piston"
      );
    }

    let baseUrl;
    try {
      const parsed = new URL(configuredUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Use an http:// or https:// URL.");
      baseUrl = parsed.toString().replace(/\/+$/, "");
    } catch (error) {
      return reply("❌ PISTON_API_URL is invalid. Use the base URL of your Piston server (for example, http://127.0.0.1:2000).");
    }

    reply("⚙️ Running " + lang + " code...");
    try {
      const response = await axios.post(baseUrl + "/api/v2/execute", {
        language: lang,
        version: "*",
        files: [{ content: code }]
      }, { timeout: 30000 });

      const result = response.data?.run;
      const compile = response.data?.compile;
      const output = [
        compile?.output || [compile?.stdout, compile?.stderr].filter(Boolean).join("\n"),
        result?.output || [result?.stdout, result?.stderr].filter(Boolean).join("\n")
      ].filter(Boolean).join("\n").trim() || "(no output)";
      const limited = output.length > 2000 ? output.slice(0, 2000) + "\n...(truncated)" : output;
      const exitCode = result?.code ?? compile?.code ?? "unknown";

      try {
        const served = await fileServer.serveCodePage(code, lang, "Code Run — " + lang);
        reply("📎 *Download code:* " + served.url + config.footer);
      } catch (error) {
        console.warn("[Code Runner] Could not create source download page:", error.message);
      }

      return reply(
        "┌ ❏ ◆ ⌜⚙️ 𝗖𝗢𝗗𝗘 𝗢𝗨𝗧𝗣𝗨𝗧⌟ ◆\n│\n" +
        "├◆ 🌐 Language: " + lang + "\n" +
        "├◆ ⏱️ Exit: " + exitCode + "\n│\n" +
        "```\n" + limited + "\n```\n└ ❏" + config.footer
      );
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.message || error.message;
      console.error("[Code Runner] Piston request failed:", status || "network error", message);
      if (status === 404) {
        return reply("❌ Piston endpoint not found. PISTON_API_URL must be the server base URL, not a URL ending in /api/v2.");
      }
      if (status === 401 || status === 403) {
        return reply("❌ The configured Piston server rejected the request. Check its access policy and authentication settings.");
      }
      return reply("❌ Code execution failed: " + String(message).slice(0, 300));
    }
  }
};
