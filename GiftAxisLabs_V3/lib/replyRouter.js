const { AsyncLocalStorage } = require("async_hooks");
const commandContext = new AsyncLocalStorage();
const prompts = new Map();
const PROMPT_TTL = 30 * 60 * 1000;
const MAX_PROMPTS = 5000;
function promptKey(chatId, messageId) { return String(chatId) + ":" + String(messageId); }
function prunePrompts() {
    const now = Date.now();
    for (const [key, value] of prompts) if (value.expiresAt <= now) prompts.delete(key);
    while (prompts.size > MAX_PROMPTS) prompts.delete(prompts.keys().next().value);
}
function registerOutgoing(chatId, sent, context = commandContext.getStore()) {
    const id = sent?.key?.id;
    if (!id || !context?.commandName || !context.replyEnabled) return sent;
    prunePrompts();
    prompts.set(promptKey(chatId, id), {
        commandName: context.commandName,
        replyCommand: context.replyCommand || context.commandName,
        owner: context.replyOwnerOnly || !String(chatId).endsWith("@g.us") ? String(context.sender || "") : null,
        expiresAt: Date.now() + PROMPT_TTL
    });
    return sent;
}
function runWithCommand(commandName, chatId, sender, callback, replyCommand, replyEnabled, replyOwnerOnly) {
    return commandContext.run({
        commandName, chatId: String(chatId), sender: String(sender), replyCommand,
        replyEnabled: !!replyEnabled, replyOwnerOnly: !!replyOwnerOnly
    }, callback);
}
function wrapSocket(sock) {
    if (!sock || sock.__giftAxisReplyWrapped) return sock;
    const originalSendMessage = sock.sendMessage.bind(sock);
    sock.sendMessage = async function (chatId, content, options) {
        const sent = await originalSendMessage(chatId, content, options);
        registerOutgoing(chatId, sent);
        return sent;
    };
    Object.defineProperty(sock, "__giftAxisReplyWrapped", { value: true });
    return sock;
}
function unwrapMessage(message) {
    let content = message || {};
    for (let depth = 0; depth < 6; depth++) {
        const nested = content.ephemeralMessage?.message || content.viewOnceMessage?.message ||
            content.viewOnceMessageV2?.message || content.documentWithCaptionMessage?.message ||
            content.deviceSentMessage?.message;
        if (!nested) break;
        content = nested;
    }
    return content;
}
function getReplyContext(message) {
    const content = unwrapMessage(message?.message);
    const type = Object.keys(content || {})[0];
    const contextInfo = content?.[type]?.contextInfo || {};
    if (!contextInfo.stanzaId) return null;
    return { stanzaId: contextInfo.stanzaId, participant: contextInfo.participant || null,
        quotedMessage: contextInfo.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null };
}
async function dispatchReply(commands, sock, message, body, reply) {
    const context = getReplyContext(message);
    if (!context) return false;
    const chatId = message.key?.remoteJid;
    const prompt = prompts.get(promptKey(chatId, context.stanzaId));
    if (!prompt) return false;
    const sender = message.key?.participant || chatId;
    if (prompt.owner && prompt.owner !== String(sender)) return false;
    if (prompt.expiresAt <= Date.now()) { prompts.delete(promptKey(chatId, context.stanzaId)); return false; }
    const command = commands.get(prompt.replyCommand) || commands.get(prompt.commandName);
    if (!command) return false;
    const args = String(body || "").trim().split(/\s+/).filter(Boolean);
    try {
        return await runWithCommand(prompt.commandName, chatId, sender, async () => {
            if (typeof command.handleReply === "function" && await command.handleReply(sock, message, body, context)) return true;
            if (typeof command.execute !== "function") return false;
            await command.execute(sock, message, args, reply);
            return true;
        }, prompt.replyCommand, true, !!prompt.owner);
    } catch (error) {
        console.error("[ReplyRouter] Reply dispatch failed:", error.message);
        return false;
    }
}
module.exports = { getReplyContext, dispatchReply, runWithCommand, wrapSocket, registerOutgoing };
