const axios = require("axios");

const sessions = new Map();
const PAGE_SIZE = 5;

function getQuotedId(m) {
    const msg = m.message || {};
    const content = msg.extendedTextMessage || msg.imageMessage || msg.videoMessage || msg.documentMessage || {};
    return content.contextInfo?.stanzaId || null;
}

function parseVideos(html) {
    const results = [];
    const seen = new Set();
    const re = /"videoRenderer":\s*(\{.*?"videoId":"([a-zA-Z0-9_-]{11})".*?\})\s*,\s*"(?:thumbnail|trackingParams|longBylineText)"/gs;
    let match;
    while ((match = re.exec(html)) && results.length < 100) {
        const id = match[2];
        if (seen.has(id)) continue;
        seen.add(id);
        const block = match[1];
        const titleMatch = block.match(/"title":\s*\{"runs":\s*\[\{"text":"((?:\\.|[^"\\])*)"/);
        const channelMatch = block.match(/"ownerText":\s*\{"runs":\s*\[\{"text":"((?:\\.|[^"\\])*)"/);
        const lengthMatch = block.match(/"lengthText":\s*\{"accessibility":\s*\{"accessibilityData":\s*\{"label":"([^"]+)"/);
        const decode = value => { try { return JSON.parse('"'+value+'"'); } catch { return value || "Unknown"; } };
        results.push({ id, title: decode(titleMatch?.[1]), channel: decode(channelMatch?.[1]), duration: lengthMatch?.[1] || "N/A", url: "https://youtu.be/"+id });
    }
    if (!results.length) {
        for (const m of html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)) {
            if (!seen.has(m[1])) { seen.add(m[1]); results.push({ id:m[1], title:"YouTube result", channel:"", duration:"N/A", url:"https://youtu.be/"+m[1] }); }
            if (results.length >= 100) break;
        }
    }
    return results;
}

async function search(query) {
    const response = await axios.get("https://www.youtube.com/results", {
        params: { search_query: query },
        timeout: 15000,
        headers: { "User-Agent": "Mozilla/5.0" }
    });
    return parseVideos(response.data);
}

function pageText(session, page) {
    const start = page * PAGE_SIZE;
    const items = session.results.slice(start, start + PAGE_SIZE);
    const lines = items.map((v, i) => `${start+i+1}. *${v.title}*\n   👤 ${v.channel || "YouTube"} · ⏱️ ${v.duration}\n   🔗 ${v.url}`);
    return `🎵 *YouTube results for: ${session.query}*\n\n${lines.join("\n\n")}\n\nReply to THIS message with a number to select, *next* for more, or *download N* for a permitted download.\nPage ${page+1}/${Math.max(1,Math.ceil(session.results.length/PAGE_SIZE))}`;
}

async function execute(sock, m, args, reply) {
    if (!args.length) return reply("Usage: .song <artist or song name>\nExample: .song Burna Boy");
    const query = args.join(" ");
    try {
        const results = await search(query);
        if (!results.length) return reply("❌ No YouTube results found.");
        const key = m.key.remoteJid + ":" + (m.key.participant || m.key.remoteJid);
        const session = { query, results, page: 0, owner: key };
        sessions.set(key, session);
        const sent = await reply(pageText(session, 0));
        if (sent?.key?.id) session.messageId = sent.key.id;
        return sent;
    } catch (error) {
        return reply("❌ YouTube search failed: " + error.message);
    }
}

async function handleReply(sock, m, body) {
    const quotedId = getQuotedId(m);
    if (!quotedId) return false;
    const key = m.key.remoteJid + ":" + (m.key.participant || m.key.remoteJid);
    const session = sessions.get(key);
    if (!session || session.messageId !== quotedId) return false;
    const input = String(body || "").trim().toLowerCase();
    if (input === "next" || input === "more") {
        const maxPage = Math.ceil(session.results.length / PAGE_SIZE) - 1;
        if (session.page >= maxPage) {
            await sock.sendMessage(m.key.remoteJid, { text: "That is the last page. Reply to the results message with a number to select a song." }, { quoted: m });
            return true;
        }
        session.page++;
    } else {
        const downloadMatch = input.match(/^(?:download\s+)?(\d+)$/);
        if (!downloadMatch) {
            await sock.sendMessage(m.key.remoteJid, { text: "Reply with a result number, or *next* to see more." }, { quoted: m });
            return true;
        }
        const index = Number(downloadMatch[1]) - 1;
        const item = session.results[index];
        if (!item) {
            await sock.sendMessage(m.key.remoteJid, { text: "That number is not in the results. Reply to the latest results message with a valid number." }, { quoted: m });
            return true;
        }
        await sock.sendMessage(m.key.remoteJid, { text: `🎵 *${item.title}*\n👤 ${item.channel}\n⏱️ ${item.duration}\n🔗 ${item.url}\n\nAudio downloading/sharing is only available for recordings you own or are authorised to download and redistribute. This result is a YouTube link.` }, { quoted: m });
        return true;
    }
    const sent = await sock.sendMessage(m.key.remoteJid, { text: pageText(session, session.page) }, { quoted: m });
    session.messageId = sent?.key?.id;
    return true;
}

module.exports = { name: "song",
    replyEnabled: true,
    replyOwnerOnly: true,
    replyEnabled: true,
    replyOwnerOnly: true, alias: ["music", "yt"], execute, handleReply };
