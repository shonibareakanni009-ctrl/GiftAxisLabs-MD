module.exports = {
    name: "mathcalc",
    async execute(sock, m, args, reply) {
        try { const res = eval(args.join(' ')); reply(`📊 Result: ${res}`); } catch(e) { reply('❌ Invalid Math Expression.'); }
    }
};
