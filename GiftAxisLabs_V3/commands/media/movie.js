"use strict";

const movies = require("../../lib/movieLibrary");
const pending = new Map();
const TTL = 15 * 60 * 1000;

function requestKey(m) {
  return String(m.key.remoteJid) + ":" + String(m.key.participant || m.key.remoteJid);
}
function sizeText(bytes) {
  return bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + " GB" : Math.round(bytes / 1048576) + " MB";
}
function help() {
  return "🎬 *GiftAxis movie library*\n" +
    ".movie <title> — search eligible movies\n" +
    ".movie select <number> — select a match\n" +
    ".movie confirm — approve a new download\n" +
    ".movie cancel — cancel the request\n\n" +
    "Only public-domain, CC BY, and CC BY-SA items are eligible.";
}

module.exports = {
  name: "movie",
    replyEnabled: true,
    replyOwnerOnly: true,
    replyEnabled: true,
    replyOwnerOnly: true,
    replyCommand: "movie",
  alias: ["movies", "film"],
  async execute(sock, m, args, reply) {
    const key = requestKey(m);
    let action = String(args[0] || "").toLowerCase();
    if (!args.length || action === "help") return reply(help());

    if (action === "url") {
      const directUrl = String(args[1] || "").trim();
      if (!directUrl) return reply("Usage: .movie url <direct-video-url> [title]");
      let title = args.slice(2).join(" ").trim();
      if (!title) {
        try { title = decodeURIComponent(new URL(directUrl).pathname.split("/").pop() || "Movie"); }
        catch (_) { title = "Movie"; }
      }
      pending.set(key, { directUrl, directTitle: title, selected: null, expiresAt: Date.now() + TTL });
      return reply("🎬 *Direct video link received:* " + title +
        "\nOnly continue if you have permission to download and share this file. The link must point directly to an MP4, M4V, or WebM file." +
        "\n\nReply with .movie confirm to download it, or .movie cancel to stop.");
    }

    if (action === "cancel") {
      pending.delete(key);
      return reply("✅ Request cancelled. No download was started.");
    }

    if (/^\\d+$/.test(action) && pending.get(key)?.results) { args.splice(0, 1, "select", action); action = "select"; }\n\n    if (action === "select") {
      const state = pending.get(key);
      if (!state || state.expiresAt < Date.now() || !state.results) {
        pending.delete(key);
        return reply("Your search expired. Search again with .movie <title>.");
      }
      const number = Number(args[1]);
      if (!Number.isInteger(number) || number < 1 || number > state.results.length) {
        return reply("Choose a result number between 1 and " + state.results.length + ".");
      }
      const item = state.results[number - 1];
      const cached = await movies.getCached(item.identifier);
      if (cached) {
        const link = movies.linkFor(cached);
        if (!link) return reply("✅ This movie is already cached, but no public link is configured. Set PUBLIC_URL or enable the public tunnel.");
        pending.delete(key);
        return reply("✅ *Already saved in GiftAxis MD*\n🎬 " + cached.title +
          "\n📦 " + sizeText(cached.size) + "\n👤 Attribution: " + (cached.creator || "Unknown creator") + "\n📜 Licence: " + cached.licenseUrl + "\n⬇️ Download: " + link);
      }
      state.selected = item;
      state.results = null;
      state.expiresAt = Date.now() + TTL;
      pending.set(key, state);
      return reply("🎬 *Selected:* " + item.title + " (" + item.year + ")" +
        "\n📚 Provider: " + item.provider + "\n⚖️ Licence: " + item.licenseUrl +
        "\n\nThis movie is not cached. Reply with .movie confirm to download it to GiftAxis MD local storage, or .movie cancel to stop. No download starts until you confirm.");
    }

    if (action === "confirm") {
      const state = pending.get(key);
      if (!state || (!state.selected && !state.directUrl) || state.expiresAt < Date.now()) {
        pending.delete(key);
        return reply("There is no pending download to confirm. Search again with .movie <title>.");
      }
      if (state.downloading) return reply("⏳ This movie is already downloading for your request.");
      state.downloading = true;
      pending.set(key, state);
      await reply("⏳ Confirmed. Saving *" + (state.selected ? state.selected.title : state.directTitle) + "* to GiftAxis MD local storage...");
      try {
        const record = state.directUrl
          ? await movies.downloadDirectMovie(state.directUrl, state.directTitle)
          : await movies.downloadArchiveMovie(state.selected);
        const link = movies.linkFor(record);
        pending.delete(key);
        if (!link) return reply("✅ Saved locally: " + record.title + "\n📦 " + sizeText(record.size) +
          "\nNo public URL is configured. Set PUBLIC_URL or enable the public tunnel to share it.");
        return reply("✅ *Movie saved successfully*\n🎬 " + record.title + "\n📦 " +
          sizeText(record.size) + "\n👤 Attribution: " + (record.creator || "Unknown creator") + "\n📜 Licence: " + record.licenseUrl + "\n⬇️ Your download link: " + link +
          "\n\nThe file is cached locally for future requests.");
      } catch (error) {
        pending.delete(key);
        console.error("[GiftAxis Movie] Download failed:", error.message);
        return reply("❌ Download failed: " + error.message);
      }
    }

    const query = args.join(" ").trim();
    if (!query) return reply(help());
    await reply("🔎 Searching the supported, licence-filtered catalogue for *" + query + "*...");
    try {
      const results = await movies.searchArchive(query);
      if (!results.length) {
        return reply("No eligible results were found. The current provider only lists items declaring a public-domain, CC BY, or CC BY-SA licence.");
      }
      pending.set(key, { results, selected: null, expiresAt: Date.now() + TTL });
      const lines = results.map((item, i) =>
        (i + 1) + ". *" + item.title + "* (" + item.year + ")\n   " +
        item.creator + "\n   Licence: " + item.licenseUrl
      ).join("\n\n");
      return reply("🎬 *Eligible matches for " + query + ":*\n\n" + lines +
        "\n\nChoose with .movie select <number>. GiftAxis MD will ask for confirmation before downloading.");
    } catch (error) {
      console.error("[GiftAxis Movie] Search failed:", error.message);
      return reply("❌ Movie search failed: " + error.message);
    }
  }
};
