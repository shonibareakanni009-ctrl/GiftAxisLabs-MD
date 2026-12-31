"use strict";

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");
const ngrok = require("./ngrokManager");

const STORE = path.join(__dirname, "../data/movies");
const INDEX = path.join(STORE, "index.json");
const configuredMax = Number(process.env.MOVIE_MAX_BYTES || 2147483648);
const MAX_BYTES = Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : 2147483648;
const VIDEO_EXTS = new Set([".mp4", ".m4v", ".webm"]);
const LICENSES = [
  /^https?:\/\/creativecommons\.org\/publicdomain\/(?:mark|zero)\/1\.0\/?$/i,
  /^https?:\/\/creativecommons\.org\/licenses\/by(?:-sa)?\/(?:1\.0|2\.0|2\.5|3\.0|4\.0)\/?$/i
];
const inFlight = new Map();
fs.ensureDirSync(STORE);

function allowedLicense(value) {
  const values = Array.isArray(value) ? value : [value];
  return values.some(v => LICENSES.some(re => re.test(String(v || "").trim())));
}
function readIndex() {
  try {
    const data = fs.readJsonSync(INDEX);
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch (_) { return {}; }
}
function publicBase() {
  const configured = String(process.env.PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const tunnel = typeof ngrok.getUrl === "function" ? ngrok.getUrl() : "";
  return configured || String(tunnel || "").replace(/\/+$/, "");
}
function linkFor(record) {
  const base = publicBase();
  return base ? base + "/movie-download/" + encodeURIComponent(record.token) : null;
}
function safeName(value) {
  return String(value || "movie").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^\.+|\.+$/g, "").slice(0, 80) || "movie";
}

async function searchArchive(query) {
  const terms = String(query || "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  if (!terms.length) throw new Error("Enter a movie title.");
  const escapeTerm = s => s.replace(/[+\-&|!(){}\[\]^"~*?:\\/]/g, "\\$&");
  const q = terms.map(term => "title:" + escapeTerm(term)).join(" AND ") + " AND mediatype:movies";
  const params = new URLSearchParams({ q, rows: "40", output: "json" });
  ["identifier", "title", "year", "creator", "licenseurl"].forEach(f => params.append("fl[]", f));
  const response = await axios.get("https://archive.org/advancedsearch.php?" + params.toString(), {
    timeout: 20000, headers: { "User-Agent": "GiftAxisMD/1.0 rights-filtered-media-search" }
  });
  const docs = response.data && response.data.response && response.data.response.docs;
  if (!Array.isArray(docs)) throw new Error("The movie catalogue returned an invalid response.");
  return docs.filter(x => x.identifier && x.title && allowedLicense(x.licenseurl)).slice(0, 8).map(x => ({
    provider: "Internet Archive", identifier: x.identifier, title: x.title,
    year: x.year || "Year unknown",
    creator: Array.isArray(x.creator) ? x.creator.join(", ") : (x.creator || "Unknown creator"),
    licenseUrl: Array.isArray(x.licenseurl) ? x.licenseurl[0] : x.licenseurl
  }));
}

async function getCached(identifier) {
  const item = readIndex()[identifier];
  return item && item.token && item.filePath && await fs.pathExists(item.filePath) ? item : null;
}
async function getItemFile(identifier) {
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(String(identifier || ""))) throw new Error("Invalid catalogue identifier.");
  const response = await axios.get("https://archive.org/metadata/" + encodeURIComponent(identifier), {
    timeout: 20000, headers: { "User-Agent": "GiftAxisMD/1.0 rights-filtered-media-download" }
  });
  const data = response.data;
  if (!data || !data.metadata || !Array.isArray(data.files)) throw new Error("Movie metadata is unavailable.");
  const license = data.metadata.licenseurl || "";
  if (!allowedLicense(license)) throw new Error("This item does not declare a redistribution-friendly public-domain, CC BY, or CC BY-SA licence.");
  const files = data.files.filter(f => {
    const name = String(f.name || "");
    const ext = path.extname(name).toLowerCase();
    const size = Number(f.size || 0);
    return !name.includes("/") && !name.includes("\\") && VIDEO_EXTS.has(ext) && size > 0 && size <= MAX_BYTES;
  });
  files.sort((a, b) => (/mpeg4|mp4/i.test(a.format || "") ? 0 : 1) - (/mpeg4|mp4/i.test(b.format || "") ? 0 : 1) || Number(b.size) - Number(a.size));
  if (!files.length) throw new Error("No MP4, M4V, or WebM file under the configured size limit was found.");
  return { file: files[0], license };
}

async function downloadArchiveMovie(item) {
  const cached = await getCached(item.identifier);
  if (cached) return cached;
  if (inFlight.has(item.identifier)) return inFlight.get(item.identifier);
  const task = (async () => {
    const info = await getItemFile(item.identifier);
    const ext = path.extname(info.file.name).toLowerCase();
    const filename = safeName(item.title) + "-" + item.identifier + ext;
    const finalPath = path.join(STORE, filename);
    const tempPath = finalPath + "." + crypto.randomBytes(6).toString("hex") + ".part";
    const url = "https://archive.org/download/" + encodeURIComponent(item.identifier) + "/" + encodeURIComponent(info.file.name);
    try {
      const response = await axios.get(url, {
        responseType: "stream", timeout: 15 * 60 * 1000, maxRedirects: 5, maxContentLength: MAX_BYTES,
        headers: { "User-Agent": "GiftAxisMD/1.0 rights-filtered-media-download" }
      });
      const finalUrl = response.request && response.request.res && response.request.res.responseUrl ||
        response.request && response.request._redirectable && response.request._redirectable._currentUrl || url;
      const host = new URL(finalUrl).hostname.toLowerCase();
      if (!(host === "archive.org" || host.endsWith(".archive.org"))) {
        response.data.destroy();
        throw new Error("The file host changed to an untrusted domain; download stopped.");
      }
      if (String(response.headers["content-type"] || "").toLowerCase().includes("text/html")) {
        response.data.destroy();
        throw new Error("The provider returned a web page instead of a movie file.");
      }
      const length = Number(response.headers["content-length"] || 0);
      if (length && length > MAX_BYTES) {
        response.data.destroy();
        throw new Error("The movie exceeds the configured size limit.");
      }
      let received = 0;
      const byteLimit = new Transform({
        transform(chunk, encoding, callback) {
          received += chunk.length;
          if (received > MAX_BYTES) return callback(new Error("The movie exceeded the configured size limit during transfer."));
          callback(null, chunk);
        }
      });
      await pipeline(response.data, byteLimit, fs.createWriteStream(tempPath, { flags: "wx" }));
      const stat = await fs.stat(tempPath);
      if (!stat.size || stat.size > MAX_BYTES) throw new Error("The downloaded file is empty or exceeds the configured size limit.");
      await fs.move(tempPath, finalPath, { overwrite: true });
      const record = {
        provider: "Internet Archive", identifier: item.identifier, title: item.title,
        year: item.year || "", creator: item.creator || "", licenseUrl: info.license, filePath: finalPath,
        fileName: filename, size: stat.size,
        token: crypto.randomBytes(24).toString("hex"), downloadedAt: new Date().toISOString()
      };
      const index = readIndex();
      index[item.identifier] = record;
      await fs.writeJson(INDEX, index, { spaces: 2 });
      return record;
    } catch (error) {
      await fs.remove(tempPath).catch(() => {});
      await fs.remove(finalPath).catch(() => {});
      throw error;
    }
  })();
  inFlight.set(item.identifier, task);
  try { return await task; } finally { inFlight.delete(item.identifier); }
}

function registerRoutes(app) {
  app.get("/movie-download/:token", async (req, res) => {
    const token = String(req.params.token || "");
    if (!/^[a-f0-9]{48}$/.test(token)) return res.status(404).send("Download not found.");
    const record = Object.values(readIndex()).find(x => x.token === token);
    if (!record || !record.filePath || !(await fs.pathExists(record.filePath))) {
      return res.status(404).send("This movie is no longer available.");
    }
    res.setHeader("Content-Type", record.filePath.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4");
    res.setHeader("Content-Length", String((await fs.stat(record.filePath)).size));
    res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(record.fileName || "movie.mp4"));
    res.setHeader("X-Content-Type-Options", "nosniff");
    fs.createReadStream(record.filePath).pipe(res);
  });
}


async function downloadDirectMovie(rawUrl, title) {
  let parsed;
  try { parsed = new URL(String(rawUrl || "")); } catch (_) { throw new Error("Provide a valid direct video URL."); }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Only HTTP and HTTPS video links are supported.");
  if (parsed.username || parsed.password) throw new Error("URLs containing embedded credentials are not supported.");
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) throw new Error("Local and private hosts are not allowed.");
  const dns = require("dns").promises;
  const net = require("net");
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addresses.length || addresses.some(x => {
    const ip = x.address.toLowerCase();
    if (ip === "::1" || ip === "::" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) return true;
    if (ip.startsWith("::ffff:")) return true;
    if (net.isIPv4(ip)) {
      const p = ip.split(".").map(Number);
      return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) ||
        (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) ||
        (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
    }
    return false;
  })) throw new Error("The URL resolves to a local or private network address.");
  const filenameFromUrl = decodeURIComponent(path.basename(parsed.pathname || ""));
  const ext = path.extname(filenameFromUrl).toLowerCase();
  if (!VIDEO_EXTS.has(ext)) throw new Error("The URL must point directly to an MP4, M4V, or WebM file.");
  const id = crypto.createHash("sha256").update(parsed.toString()).digest("hex").slice(0, 24);
  const index = readIndex();
  if (index["direct-" + id] && await fs.pathExists(index["direct-" + id].filePath)) return index["direct-" + id];
  const filename = safeName(title || path.basename(filenameFromUrl, ext)) + "-" + id + ext;
  const finalPath = path.join(STORE, filename);
  const tempPath = finalPath + "." + crypto.randomBytes(6).toString("hex") + ".part";
  try {
    const response = await axios.get(parsed.toString(), {
      responseType: "stream", timeout: 15 * 60 * 1000, maxRedirects: 0, maxContentLength: MAX_BYTES,
      headers: { "User-Agent": "GiftAxisMD/1.0 authorised-direct-media-download" }
    });
    const contentType = String(response.headers["content-type"] || "").toLowerCase();
    if (contentType.includes("text/html") || contentType.includes("application/json")) {
      response.data.destroy();
      throw new Error("The URL returned a webpage or API response, not a video file.");
    }
    const length = Number(response.headers["content-length"] || 0);
    if (length > MAX_BYTES) { response.data.destroy(); throw new Error("The video exceeds the configured size limit."); }
    let received = 0;
    const limiter = new Transform({ transform(chunk, encoding, callback) {
      received += chunk.length;
      callback(received > MAX_BYTES ? new Error("The video exceeded the configured size limit.") : null, chunk);
    }});
    await pipeline(response.data, limiter, fs.createWriteStream(tempPath, { flags: "wx" }));
    const stat = await fs.stat(tempPath);
    if (!stat.size) throw new Error("The downloaded video is empty.");
    await fs.move(tempPath, finalPath, { overwrite: true });
    const record = { provider: "Authorised direct URL", identifier: "direct-" + id,
      title: title || path.basename(filenameFromUrl, ext), creator: "User-provided source",
      licenseUrl: "User-confirmed permission to download", filePath: finalPath,
      fileName: filename, size: stat.size, token: crypto.randomBytes(24).toString("hex"),
      downloadedAt: new Date().toISOString() };
    index["direct-" + id] = record;
    await fs.writeJson(INDEX, index, { spaces: 2 });
    return record;
  } catch (error) {
    await fs.remove(tempPath).catch(() => {});
    await fs.remove(finalPath).catch(() => {});
    throw error;
  }
}

module.exports = { searchArchive, getCached, downloadArchiveMovie, downloadDirectMovie, linkFor, registerRoutes, allowedLicense };
