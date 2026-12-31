"use strict";

let ngrok;
let _listener = null;
let _publicUrl = null;
let _isRunning = false;
let _publicIp = null;

async function detectPublicIp() {
    if (_publicIp) return _publicIp;
    const axios = require("axios");
    const endpoints = ["https://api.ipify.org?format=json", "https://ipwho.is/"];
    for (const endpoint of endpoints) {
        try {
            const response = await axios.get(endpoint, { timeout: 7000 });
            const candidate = response.data?.ip || response.data?.ip_address;
            if (candidate && /^(?:\\d{1,3}\\.){3}\\d{1,3}$/.test(candidate)) {
                _publicIp = candidate;
                console.log(`🌐 [Network] Detected public IP: ${_publicIp}`);
                return _publicIp;
            }
        } catch (error) {
            console.warn(`⚠️ [Network] Public IP lookup failed: ${error.message}`);
        }
    }
    return null;
}

function loadNgrok() {
    if (ngrok) return true;
    try {
        // Official in-process SDK: no ngrok.exe child process or external CLI.
        ngrok = require("@ngrok/ngrok");
        return true;
    } catch (error) {
        console.error("⚠️ [Ngrok] Official SDK is unavailable. Run: npm install @ngrok/ngrok");
        console.error(`[Ngrok] Load error: ${error.message}`);
        return false;
    }
}

async function startTunnel(port, authToken) {
    if (!loadNgrok()) return null;
    if (_isRunning && _publicUrl) return _publicUrl;

    try {
        const token = String(authToken || process.env.NGROK_AUTHTOKEN || process.env.NGROK_AUTH_TOKEN || "").trim();
        if (!token) {
            throw new Error("Ngrok auth token is missing. Set ngrokAuthToken in config.js or NGROK_AUTH_TOKEN in .env.");
        }

        const listener = await ngrok.forward({
            addr: `localhost:${Number(port)}`,
            proto: "http",
            authtoken: token,
            on_status_change: (addr, error) => {
                if (error) {
                    console.warn(`⚠️ [Ngrok] Tunnel status changed for ${addr}: ${error}`);
                } else {
                    console.log(`🌐 [Ngrok] Tunnel status changed: ${addr}`);
                }
            }
        });

        const url = typeof listener?.url === "function" ? listener.url() : null;
        if (!url) {
            throw new Error("The ngrok SDK connected but did not return a public URL.");
        }

        _listener = listener;
        _publicUrl = url;
        _isRunning = true;

        console.log(`🌍 [Ngrok] Tunnel started: ${_publicUrl}`);
        console.log(`🌍 [Ngrok] Dashboard: ${_publicUrl}/dashboard`);
        console.log(`🌍 [Ngrok] Pair URL:   ${_publicUrl}/pair`);
        return _publicUrl;
    } catch (error) {
        _listener = null;
        _publicUrl = null;
        _isRunning = false;
        console.error("❌ [Ngrok] Failed to start tunnel:", error.message);
        if (/authtoken|auth token|authentication/i.test(error.message)) {
            console.error("💡 [Ngrok] Check ngrokAuthToken in config.js or NGROK_AUTH_TOKEN in .env.");
            console.error("💡 [Ngrok] Get your token: https://dashboard.ngrok.com/get-started/your-authtoken");
        }
        return null;
    }
}

function getPublicIp() { return _publicIp; }
function getUrl() { return _publicUrl; }
function isRunning() { return _isRunning; }

async function stopTunnel() {
    if (!_listener) {
        _isRunning = false;
        _publicUrl = null;
        return;
    }

    try {
        // Closing the listener also shuts down its ngrok session when no
        // other listeners are using that session.
        await _listener.close();
        _listener = null;
        _isRunning = false;
        _publicUrl = null;
        console.log("🛑 [Ngrok] Tunnel stopped.");
    } catch (error) {
        console.error("❌ [Ngrok] Stop error:", error.message);
    }
}

function getStatus() {
    if (!_isRunning || !_publicUrl) {
        return "🔴 Ngrok: Not running\\n💡 Add ngrokAuthToken to config.js";
    }
    return `🟢 Ngrok: Active\\n🌍 URL: ${_publicUrl}\\n📊 Dashboard: ${_publicUrl}/dashboard\\n🔗 Pair: ${_publicUrl}/pair`;
}

module.exports = { startTunnel, stopTunnel, getUrl, getPublicIp, detectPublicIp, isRunning, getStatus };
