// Shared WhatsApp reply detection and command routing.
// Commands can export handleReply(sock, message, body, context) to consume replies.
function unwrapMessage(message) {
    let content = message || {};
    for (let depth = 0; depth < 6; depth++) {
        const nested = content.ephemeralMessage?.message ||
            content.viewOnceMessage?.message ||
            content.viewOnceMessageV2?.message ||
            content.documentWithCaptionMessage?.message ||
            content.deviceSentMessage?.message;
        if (!nested) break;
        content = nested;
    }
    return content;
}

function getReplyContext(message) {
    const content = unwrapMessage(message?.message);
    const type = Object.keys(content || {})[0];
    const payload = content?.[type] || {};
    const contextInfo = payload.contextInfo ||
        content?.extendedTextMessage?.contextInfo ||
        content?.imageMessage?.contextInfo ||
        content?.videoMessage?.contextInfo ||
        content?.documentMessage?.contextInfo ||
        {};
    if (!contextInfo.stanzaId) return null;
    return {
        stanzaId: contextInfo.stanzaId,
        participant: contextInfo.participant || null,
        quotedMessage: contextInfo.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null,
        isReply: true
    };
}

async function dispatchReply(commands, sock, message, body) {
    const context = getReplyContext(message);
    if (!context) return false;

    // Keep a common context available for diagnostics and future command integrations.
    global.lastWhatsAppReply = {
        chatId: message.key?.remoteJid,
        sender: message.key?.participant || message.key?.remoteJid,
        quotedMessageId: context.stanzaId,
        quotedParticipant: context.participant,
        body: String(body || ""),
        receivedAt: Date.now()
    };

    for (const command of commands.values()) {
        if (typeof command?.handleReply !== "function") continue;
        try {
            const handled = await command.handleReply(sock, message, body, context);
            if (handled) return true;
        } catch (error) {
            console.error("[ReplyRouter] Command reply handler failed:", error.message);
        }
    }
    return false;
}

module.exports = { getReplyContext, dispatchReply };
