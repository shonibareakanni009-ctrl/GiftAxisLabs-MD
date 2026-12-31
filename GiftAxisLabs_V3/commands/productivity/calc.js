module.exports = {
    name: "mathcalc",
    description: "Safely evaluate a basic arithmetic expression",
    category: "productivity",
    async execute(sock, m, args, reply) {
        const expression = args.join(" ").trim();
        if (!expression) return reply("Usage: .mathcalc <arithmetic expression>");
        if (expression.length > 100 || expression.split("").some(ch => !"0123456789+-*/().% \\t\\r\\n".includes(ch))) {
            return reply("❌ Only numbers and basic arithmetic operators are allowed.");
        }
        try {
            const result = Function('"use strict"; return (' + expression + ')')();
            if (!Number.isFinite(result)) return reply("❌ Expression has no finite result.");
            return reply("📊 Result: " + result);
        } catch (_) {
            return reply("❌ Invalid math expression.");
        }
    }
};
