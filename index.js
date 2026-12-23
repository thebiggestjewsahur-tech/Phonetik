/*
 * Phonetik — Kettu / Revenge / Vendetta-family plugin
 * Converts outgoing message text into approximate phonetic spelling.
 *
 * Commands:
 *   /phonetik on
 *   /phonetik off
 *   /phonetik toggle
 *
 * This plugin only modifies your outgoing text messages.
 */
(function () {
    "use strict";

    const root = typeof window !== "undefined" ? window : globalThis;
    const vendetta = root.vendetta;
    const bunny = root.bunny;

    let enabled = true;
    let unpatch = null;

    const dictionary = {
        "because": "becuz",
        "you": "u",
        "your": "yor",
        "you're": "yor",
        "are": "r",
        "what": "wut",
        "know": "no",
        "though": "tho",
        "through": "thru",
        "people": "peepl",
        "really": "rilly",
        "something": "sumthin",
        "nothing": "nuthin",
        "anything": "anythin",
        "everything": "everythin",
        "going": "goin",
        "doing": "doin",
        "talking": "tawkin",
        "about": "abowt",
        "friend": "frend",
        "friends": "frends",
        "beautiful": "byootiful",
        "right": "rite",
        "night": "nite",
        "light": "lite",
        "write": "rite",
        "said": "sed",
        "once": "wuns",
        "come": "kum",
        "some": "sum",
        "love": "luv",
        "enough": "enuf",
        "laugh": "laf",
        "phone": "fone",
        "photo": "foto",
        "throughout": "thruout",
        "their": "thair",
        "there": "thair",
        "they're": "thair",
        "where": "wair",
        "were": "wur",
        "which": "wich",
        "would": "wood",
        "could": "kud",
        "should": "shud",
        "people's": "peepls",
        "okay": "ok",
        "probably": "probly",
        "different": "difrent",
        "favorite": "favrit",
        "every": "evry",
        "already": "allredy",
        "little": "littel",
        "always": "allways",
        "please": "pleez",
        "first": "furst",
        "again": "agen",
        "sure": "shur",
        "school": "skool",
        "cool": "kool",
        "message": "mesij",
        "messages": "mesijes"
    };

    function preserveCase(original, replacement) {
        if (original === original.toUpperCase()) return replacement.toUpperCase();
        if (original[0] === original[0].toUpperCase()) {
            return replacement.charAt(0).toUpperCase() + replacement.slice(1);
        }
        return replacement;
    }

    function phoneticWord(word) {
        const lower = word.toLowerCase();
        if (dictionary[lower]) return preserveCase(word, dictionary[lower]);

        // General sound-oriented substitutions for words not in the dictionary.
        let out = lower
            .replace(/ough/g, "uff")
            .replace(/tion\b/g, "shun")
            .replace(/sion\b/g, "zhun")
            .replace(/ph/g, "f")
            .replace(/ck/g, "k")
            .replace(/qu/g, "kw")
            .replace(/ee/g, "ee")
            .replace(/oo/g, "oo")
            .replace(/igh/g, "eye")
            .replace(/ght\b/g, "t")
            .replace(/wr/g, "r")
            .replace(/kn/g, "n")
            .replace(/mb\b/g, "m")
            .replace(/wh/g, "w");

        // Preserve a word unchanged if no useful sound substitution applied.
        return out === lower ? word : preserveCase(word, out);
    }

    function transform(text) {
        // Keep URLs, email addresses, and custom emoji tokens intact.
        const protectedParts = [];
        const tokenized = text.replace(
            /(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|<a?:[A-Za-z0-9_]+:\d+>)/g,
            (match) => {
                const token = `\u0000PH${protectedParts.length}\u0000`;
                protectedParts.push(match);
                return token;
            }
        );

        let converted = tokenized.replace(/[A-Za-z']+/g, phoneticWord);
        converted = converted.replace(/\u0000PH(\d+)\u0000/g, (_, index) => protectedParts[Number(index)]);
        return converted;
    }

    function getMessageObject(args) {
        // Discord's sendMessage normally receives (channelId, messageObject, ...).
        for (let i = 0; i < args.length; i++) {
            const item = args[i];
            if (item && typeof item === "object" && typeof item.content === "string") {
                return item;
            }
        }
        return null;
    }

    function beforeSend(args) {
        const message = getMessageObject(args);
        if (!message || typeof message.content !== "string") return;

        const command = message.content.trim().toLowerCase();
        if (/^\/phonetik(?:\s+(on|off|toggle|status))?$/.test(command)) {
            const action = command.split(/\s+/)[1] || "toggle";
            if (action === "on") enabled = true;
            else if (action === "off") enabled = false;
            else if (action === "status") {
                // Status is handled locally; do not send the command to Discord.
            } else enabled = !enabled;

            // Blank content prevents the local toggle command from appearing in chat.
            message.content = "";
            try {
                const toast = vendetta?.ui?.toasts?.showToast;
                if (typeof toast === "function") {
                    toast(`Phonetik ${enabled ? "ON" : "OFF"}`);
                }
            } catch (_) {}
            return;
        }

        if (!enabled || !message.content.trim()) return;

        // Leave slash commands and bot commands untouched.
        if (message.content.trim().startsWith("/")) return;

        message.content = transform(message.content);
    }

    function installPatch() {
        // Vendetta-compatible Kettu builds expose the Vendetta API.
        if (vendetta?.metro?.findByProps && vendetta?.patcher?.before) {
            const module = vendetta.metro.findByProps("sendMessage");
            if (module && typeof module.sendMessage === "function") {
                unpatch = vendetta.patcher.before("sendMessage", module, beforeSend);
                return true;
            }
        }

        // Bunny API fallback for builds exposing the Bunny plugin surface.
        if (bunny?.api?.patcher?.before && bunny?.api?.metro?.findByProps) {
            const module = bunny.api.metro.findByProps("sendMessage");
            if (module && typeof module.sendMessage === "function") {
                unpatch = bunny.api.patcher.before(module, "sendMessage", beforeSend);
                return true;
            }
        }

        console.warn("[Phonetik] Could not find Discord's sendMessage module. This Kettu build may use a different plugin API.");
        return false;
    }

    const plugin = {
        onLoad() {
            installPatch();
            console.log("[Phonetik] Loaded. Use /phonetik off to disable.");
        },
        onUnload() {
            if (typeof unpatch === "function") unpatch();
            unpatch = null;
            console.log("[Phonetik] Unloaded.");
        }
    };

    // Kettu/Vendetta plugin loaders expect a default plugin export.
    if (typeof module !== "undefined" && module.exports) {
        module.exports = plugin;
    }
    root.__PHONETIK_PLUGIN__ = plugin;
    return plugin;
})();
