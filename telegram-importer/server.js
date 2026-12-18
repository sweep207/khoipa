import 'dotenv/config';
import http from 'node:http';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const env = process.env;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };\nconst json = (res, status, data) => { res.writeHead(status, { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
const supported = /\.(ipa|deb|zip|tipa|mobileconfig|dylib)$/i;
const maxBytes = (Number(env.MAX_FILE_MB) || 1024) * 1024 * 1024;
let running = false;
let lastRun = { status: 'idle', scanned: 0, imported: 0, skipped: 0, errors: [], startedAt: null, finishedAt: null };

function safeName(s) {
  return String(s || 'telegram-file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 180);
}
async function api(path, options = {}) {
  const base = String(env.ADMIN_API_URL || '').replace(/\/$/, '');
  if (!base) throw new Error('Thiếu ADMIN_API_URL');
  const r = await fetch(base + path, options);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Worker API HTTP ' + r.status);
  return data;
}
async function adminToken() {
  const d = await api('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: env.ADMIN_PASSWORD }) });
  return d.token;
}
async function github(path, options = {}) {
  const r = await fetch('https://api.github.com' + path, { ...options, headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(options.headers || {}) } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('GitHub API HTTP ' + r.status + ': ' + (data.message || 'unknown'));
  return data;
}
async function getRelease() {
  const owner = env.GITHUB_OWNER || 'sweep207';
  const repo = env.GITHUB_REPO || 'khoipa';
  const tag = env.GITHUB_RELEASE_TAG || 'telegram-imports';
  const releases = await github('/repos/' + owner + '/' + repo + '/releases?per_page=100');
  let release = releases.find(x => x.tag_name === tag);
  if (!release) release = await github('/repos/' + owner + '/' + repo + '/releases', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tag_name: tag, name: 'Telegram Imports', body: 'Files imported into Kho IPA from Telegram.' }) });
  return release;
}
async function uploadAsset(release, filename, bytes) {
  const exists = (release.assets || []).find(a => a.name === filename);
  if (exists) return exists.browser_download_url;
  const endpoint = release.upload_url.split('{')[0] + '?name=' + encodeURIComponent(filename);
  const r = await fetch(endpoint, { method: 'POST', headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, 'content-type': 'application/octet-stream', accept: 'application/vnd.github+json' }, body: bytes });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('GitHub upload HTTP ' + r.status + ': ' + (d.message || 'unknown'));
  return d.browser_download_url;
}
async function scan(channel) {
  if (running) throw new Error('Đang có lượt quét khác chạy');
  if (!env.TG_API_ID || !env.TG_API_HASH || !env.TG_SESSION) throw new Error('Chưa cấu hình TG_API_ID, TG_API_HASH và TG_SESSION');
  if (!env.GITHUB_TOKEN || !env.ADMIN_PASSWORD) throw new Error('Thiếu GITHUB_TOKEN hoặc ADMIN_PASSWORD');
  running = true;
  lastRun = { status: 'running', scanned: 0, imported: 0, skipped: 0, errors: [], startedAt: new Date().toISOString(), finishedAt: null };
  let client;
  try {
    const apiId = Number(env.TG_API_ID);
    client = new TelegramClient(new StringSession(env.TG_SESSION), apiId, env.TG_API_HASH, { connectionRetries: 5 });
    await client.connect();
    if (!await client.checkAuthorization()) throw new Error('Phiên Telegram hết hạn; hãy tạo lại TG_SESSION bằng npm run auth');
    const entity = await client.getEntity(channel);
    const release = await getRelease();
    const token = await adminToken();
    const existingApps = await api('/api/admin/apps', { headers: { authorization: 'Bearer ' + token } });
    const knownIds = new Set((existingApps.apps || []).map(a => a.id));
    for await (const message of client.iterMessages(entity, { limit: 0 })) {
      lastRun.scanned++;
      const media = message.media;
      const doc = media?.document;
      if (!doc) continue;
      const attr = doc.attributes || [];
      const fileAttr = attr.find(a => a.className === 'DocumentAttributeFilename');
      const filename = safeName(fileAttr?.fileName || ('telegram-' + message.id));
      if (!supported.test(filename)) continue;
      const size = Number(doc.size || 0);
      if (size > maxBytes) { lastRun.skipped++; lastRun.errors.push(filename + ': vượt MAX_FILE_MB'); continue; }
      const appId = 'tg-' + String(entity.id) + '-' + message.id;
      try {
        if (knownIds.has(appId)) { lastRun.skipped++; continue; }
        const bytes = await client.downloadMedia(media);
        if (!bytes || !bytes.length) throw new Error('Không tải được nội dung file');
        const assetName = safeName('tg-' + String(entity.id) + '-' + message.id + '-' + filename);
        const url = await uploadAsset(release, assetName, bytes);
        const caption = String(message.message || '').trim();
        const title = filename.replace(/\.[^.]+$/, '');
        await api('/api/admin/apps', {
          method: 'POST',
          headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
          body: JSON.stringify({ id: appId, name: title, category: 'IPA Apps', version: '', description: caption.slice(0, 4000), url, filename, size_bytes: bytes.length, source_name: 'Telegram · ' + (entity.title || channel), published: true })
        });
        lastRun.imported++;
        knownIds.add(appId);
      } catch (err) {
        lastRun.errors.push(filename + ': ' + err.message);
      }
    }
    lastRun.status = 'completed';
  } catch (err) {
    lastRun.status = 'error';
    lastRun.errors.push(err.message);
  } finally {
    if (client) await client.disconnect().catch(() => {});
    lastRun.finishedAt = new Date().toISOString();
    running = false;
  }
  return lastRun;
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }\n  if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, running, lastRun });
  if (req.method === 'POST' && url.pathname === '/scan') {
    if (!env.IMPORTER_API_KEY || req.headers.authorization !== 'Bearer ' + env.IMPORTER_API_KEY) return json(res, 401, { error: 'Unauthorized' });
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 10000) return json(res, 413, { error: 'Payload too large' }); }
    let data;
    try { data = JSON.parse(body || '{}'); } catch { return json(res, 400, { error: 'JSON không hợp lệ' }); }
    if (!data.channel || !String(data.channel).trim()) return json(res, 400, { error: 'Thiếu username hoặc link kênh Telegram công khai' });
    if (running) return json(res, 409, { error: 'Đang quét, vui lòng chờ' });
    scan(String(data.channel).trim()).catch(err => { lastRun.status = 'error'; lastRun.errors.push(err.message); lastRun.finishedAt = new Date().toISOString(); running = false; });
    return json(res, 202, { accepted: true, message: 'Đã bắt đầu quét lịch sử. Theo dõi tiến độ tại GET /health.' });
  }
  return json(res, 404, { error: 'Not found' });
});
server.listen(Number(env.PORT) || 8788, () => console.log('Kho IPA Telegram importer listening on ' + (Number(env.PORT) || 8788)));
