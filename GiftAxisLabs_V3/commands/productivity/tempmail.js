const config = require("../../config");
const axios = require("axios");
const crypto = require("crypto");

const API = "https://api.mail.tm";
const userMails = new Map();
const REQUEST_TIMEOUT = 15000;

function userKey(message) {
    return String(
        message.key?.participant ||
        message.key?.remoteJidAlt ||
        message.key?.remoteJid ||
        ""
    );
}

function fromLabel(from) {
    if (!from) return "Unknown sender";
    return from.name ? `${from.name} <${from.address || ""}>` : (from.address || "Unknown sender");
}

function cleanEmailText(value) {
    return String(value || "")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<\/?[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s{2,}/g, " ")
        .trim();
}

function authHeaders(mailbox) {
    return { Authorization: "Bearer " + mailbox.token };
}

async function createMailbox() {
    const domainResponse = await axios.get(API + "/domains", { timeout: REQUEST_TIMEOUT });
    const domains = domainResponse.data?.["hydra:member"] || [];
    const available = domains.filter(domain => domain?.isActive && !domain?.isPrivate && domain?.domain);
    if (!available.length) throw new Error("Mail.tm has no public email domains available right now.");

    let lastError;
    for (let attempt = 0; attempt < 4; attempt++) {
        const domain = available[crypto.randomInt(available.length)].domain;
        const address = "giftaxis" + crypto.randomBytes(6).toString("hex") + "@" + domain;
        const password = crypto.randomBytes(24).toString("hex");

        try {
            await axios.post(API + "/accounts", { address, password }, {
                headers: { "Content-Type": "application/json" },
                timeout: REQUEST_TIMEOUT
            });
            const tokenResponse = await axios.post(API + "/token", { address, password }, {
                headers: { "Content-Type": "application/json" },
                timeout: REQUEST_TIMEOUT
            });
            const token = tokenResponse.data?.token;
            if (!token) throw new Error("Mail.tm created the address but did not return an access token.");
            return { address, token, accountId: tokenResponse.data?.id || "", createdAt: Date.now() };
        } catch (error) {
            lastError = error;
            if (error.response?.status !== 400 && error.response?.status !== 409 && error.response?.status !== 422) {
                throw error;
            }
        }
    }
    throw lastError || new Error("Could not create a temporary email address. Try again.");
}

module.exports = {
    name: "tempmail",
    alias: ["tmpmail", "disposable"],
    description: "Create and check a temporary Mail.tm inbox",
    category: "productivity",
    async execute(sock, m, args, reply) {
        const id = userKey(m);
        if (!id) return reply("❌ Could not identify your chat. Try again in a private chat.");
        const sub = String(args[0] || "").toLowerCase();
        const mailbox = userMails.get(id);

        try {
            if (sub === "check") {
                if (!mailbox) return reply("❌ No temporary inbox is active. Use .tempmail to create one.");
                const response = await axios.get(API + "/messages", {
                    headers: authHeaders(mailbox),
                    timeout: REQUEST_TIMEOUT
                });
                const messages = response.data?.["hydra:member"] || [];
                if (!messages.length) {
                    return reply(`📬 *${mailbox.address}*\n\n📭 No emails yet. Check again in a moment.\n\nPowered by https://mail.tm` + config.footer);
                }

                const latest = messages
                    .slice()
                    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
                    .slice(0, 5);
                const lines = latest.map((item, index) =>
                    `├◆ ${index + 1}. From: ${fromLabel(item.from)}\n├◆    Subject: ${String(item.subject || "(no subject)").slice(0, 120)}\n├◆    ID: ${item.id}`
                );
                return reply(
                    `📬 *${mailbox.address}*\n│\n` +
                    lines.join("\n│\n") +
                    "\n│\n├◆ Use .tempmail read <id> to open an email\n├◆ Temporary inbox hosted by Mail.tm\n└ ❏" + config.footer
                );
            }

            if (sub === "read" && args[1]) {
                if (!mailbox) return reply("❌ No temporary inbox is active. Use .tempmail to create one.");
                const messageId = encodeURIComponent(String(args[1]).trim());
                const response = await axios.get(API + "/messages/" + messageId, {
                    headers: authHeaders(mailbox),
                    timeout: REQUEST_TIMEOUT
                });
                const email = response.data || {};
                const body = cleanEmailText(email.text || (Array.isArray(email.html) ? email.html.join(" ") : email.html) || "Empty email");
                const excerpt = body.slice(0, 1800) || "Empty email";
                await axios.patch(API + "/messages/" + messageId, { seen: true }, {
                    headers: { ...authHeaders(mailbox), "Content-Type": "application/merge-patch+json" },
                    timeout: REQUEST_TIMEOUT
                }).catch(() => null);

                return reply(
                    `📧 *Email*\n\n📨 From: ${fromLabel(email.from)}\n📋 Subject: ${String(email.subject || "(no subject)").slice(0, 160)}\n\n${excerpt}` +
                    (body.length > 1800 ? "\n\n_(Message truncated)_" : "") +
                    "\n\nPowered by https://mail.tm" + config.footer
                );
            }

            if (sub && sub !== "new") {
                return reply("Usage:\n.tempmail — create a temporary inbox\n.tempmail check — check messages\n.tempmail read <id> — read a message");
            }

            const fresh = await createMailbox();
            userMails.set(id, fresh);
            return reply(
                "┌ ❏ ◆ ⌜📬 𝗧𝗘𝗠𝗣 𝗠𝗔𝗜𝗟⌟ ◆\n│\n" +
                `├◆ 📧 ${fresh.address}\n│\n` +
                "├◆ .tempmail check — check inbox\n" +
                "├◆ .tempmail read <id> — read email\n│\n" +
                "├◆ This inbox is temporary; access is kept in this running bot instance.\n" +
                "├◆ Do not use it for banking, passwords, or sensitive accounts.\n" +
                "└ ❏\nPowered by https://mail.tm" + config.footer
            );
        } catch (error) {
            const status = error.response?.status;
            const detail = error.response?.data?.["hydra:description"] || error.response?.data?.message || error.message;
            console.error("[Temp Mail] Mail.tm request failed:", status || "network error", detail);
            if (status === 401 || status === 403) {
                userMails.delete(id);
                return reply("❌ This inbox session has expired or was rejected. Use .tempmail to create a new one.");
            }
            if (status === 429) return reply("❌ Mail.tm is receiving too many requests. Wait a moment and try again.");
            if (status === 404 && sub === "read") return reply("❌ That message was not found in this inbox. Use .tempmail check to view current message IDs.");
            return reply("❌ Temporary email service is unavailable right now. Please try again later.");
        }
    }
};
