const config = require("../../config");
const fs = require("fs-extra");
const econPath = require("path").join(__dirname, "../../data/economy.json");

async function getDB() {
    await fs.ensureFile(econPath);
    return fs.readJson(econPath).catch(() => ({}));
}
async function saveDB(db) { await fs.writeJson(econPath, db); }
function getUser(db, id) { if (!db[id]) db[id] = { balance: 0 }; return db[id]; }

const bjGames = new Map();
const SUITS = ["♠", "♥", "♦", "♣"];
const VALS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
function newDeck() { return SUITS.flatMap(s => VALS.map(v => ({ s, v }))); }
function shuffle(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}
function cardValue(card) {
    if (["J", "Q", "K"].includes(card.v)) return 10;
    return card.v === "A" ? 11 : Number(card.v);
}
function handValue(hand) {
    let total = hand.reduce((sum, card) => sum + cardValue(card), 0);
    let aces = hand.filter(card => card.v === "A").length;
    while (total > 21 && aces-- > 0) total -= 10;
    return total;
}
function display(hand) { return hand.map(card => card.v + card.s).join("  "); }

module.exports = {
    name: "blackjack",
    replyEnabled: true,
    replyOwnerOnly: true,
    replyCommand: "blackjack",
    alias: ["bj", "21game"],
    description: "Play Blackjack against the dealer — bet money",
    category: "games",
    async execute(sock, m, args, reply) {
        const sender = m.key.participant || m.key.remoteJid;
        const key = m.key.remoteJid + ":" + sender;
        const game = bjGames.get(key);
        const action = (args[0] || "").toLowerCase();

        if (game && ["hit", "h", "stand", "s", "double", "d"].includes(action)) {
            const db = await getDB();
            const user = getUser(db, sender);

            if (action === "hit" || action === "h" || action === "double" || action === "d") {
                const isDouble = action === "double" || action === "d";
                if (isDouble) {
                    if ((user.balance || 0) < game.bet) return reply("Not enough balance to double. Your current bet remains active.");
                    user.balance -= game.bet;
                    game.bet *= 2;
                    await saveDB(db);
                }
                game.player.push(game.deck.pop());
                const playerTotal = handValue(game.player);

                if (playerTotal > 21) {
                    bjGames.delete(key);
                    await saveDB(db);
                    return reply("🃏 Your: " + display(game.player) + " = " + playerTotal +
                        "\n\n💥 BUST! Lost $" + game.bet + "\n💳 $" + user.balance + config.footer);
                }
                if (!isDouble) {
                    return reply("🃏 Your: " + display(game.player) + " = " + playerTotal +
                        "\n🏠 Dealer: " + game.dealer[0].v + game.dealer[0].s +
                        " + ??\n\n.blackjack hit | stand | double" + config.footer);
                }
                return settleGame(game, key, db, user, reply);
            }
            return settleGame(game, key, db, user, reply);
        }

        if (game) return reply("A game is already active. Use .blackjack hit, stand, or double.");
        const bet = Number(args[0]);
        if (!Number.isSafeInteger(bet) || bet < 10) {
            return reply("Usage: .blackjack <bet> (minimum $10)\nThen: .blackjack hit | stand | double");
        }

        const db = await getDB();
        const user = getUser(db, sender);
        if ((user.balance || 0) < bet) return reply("Not enough! Balance: $" + (user.balance || 0));

        user.balance -= bet; // Reserve the stake before the game begins.
        const deck = shuffle(newDeck());
        const player = [deck.pop(), deck.pop()];
        const dealer = [deck.pop(), deck.pop()];
        const newGame = { deck, player, dealer, bet };
        await saveDB(db);

        const playerTotal = handValue(player);
        if (playerTotal === 21) {
            const profit = Math.floor(bet * 1.5);
            user.balance += bet + profit;
            await saveDB(db);
            return reply("🃏 " + display(player) + " = *21*\n\n🎰 BLACKJACK! Profit: +$" + profit +
                "\n💳 $" + user.balance + config.footer);
        }

        bjGames.set(key, newGame);
        return reply("┌ ❏ ◆ ⌜🃏 𝗕𝗟𝗔𝗖𝗞𝗝𝗔𝗖𝗞⌟ ◆\n│\n" +
            "├◆ 💰 Bet: $" + bet + "\n" +
            "├◆ 🃏 Your: " + display(player) + " = " + playerTotal + "\n" +
            "├◆ 🏠 Dealer: " + dealer[0].v + dealer[0].s + " + ??\n│\n" +
            "├◆ .blackjack hit (h)\n├◆ .blackjack stand (s)\n├◆ .blackjack double (d)\n└ ❏" + config.footer);
    }
};

async function settleGame(game, key, db, user, reply) {
    while (handValue(game.dealer) < 17) game.dealer.push(game.deck.pop());
    const playerTotal = handValue(game.player);
    const dealerTotal = handValue(game.dealer);
    bjGames.delete(key);

    let result;
    if (dealerTotal > 21 || playerTotal > dealerTotal) {
        user.balance = (user.balance || 0) + game.bet * 2;
        result = "🎉 WIN! Profit: +$" + game.bet;
    } else if (playerTotal === dealerTotal) {
        user.balance = (user.balance || 0) + game.bet;
        result = "🤝 PUSH — your bet was returned";
    } else {
        result = "💸 DEALER WINS. Lost $" + game.bet;
    }
    await saveDB(db);
    return reply("🃏 Your: " + display(game.player) + " = " + playerTotal +
        "\n🏠 Dealer: " + display(game.dealer) + " = " + dealerTotal +
        "\n\n" + result + "\n💳 $" + user.balance + config.footer);
}
