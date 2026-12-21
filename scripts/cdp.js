#!/usr/bin/env node
/* Drive a running Goal Setter over the Chrome DevTools Protocol.
 *
 * Start the app with debugging on. To exercise the REAL profile (their data,
 * their theme) point --user-data-dir at it; drop that flag for a throwaway run:
 *
 *   ./node_modules/electron/dist/electron.exe . \
 *     --remote-debugging-port=9222 \
 *     --user-data-dir="$APPDATA/Goal Setter" \
 *     --disable-features=CalculateNativeWinOcclusion \
 *     --disable-backgrounding-occluded-windows
 *
 * The two disable flags are not optional for screenshots: an occluded window
 * stops producing frames and Page.captureScreenshot then hangs forever.
 *
 *   node scripts/cdp.js eval probe.js    # run a file's expression, print the value
 *   node scripts/cdp.js shot out.png     # capture the window
 *
 * Use the .exe directly, never electron.cmd -- the wrapper breaks on the space
 * in "Claude Files".
 */
const fs = require('fs');

const PORT = process.env.CDP_PORT || 9222;

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target -- is the app running with --remote-debugging-port?');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params) => new Promise((res) => {
    const n = ++id;
    waiting.set(n, res);
    ws.send(JSON.stringify({ id: n, method, params: params || {} }));
  });
  return { ws, send };
}

async function main() {
  const [mode, arg] = process.argv.slice(2);
  const { ws, send } = await connect();
  if (mode === 'eval') {
    const r = await send('Runtime.evaluate',
      { expression: fs.readFileSync(arg, 'utf8'), awaitPromise: true, returnByValue: true });
    const res = r.result || {};
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
    console.log(JSON.stringify(res.result ? res.result.value : res, null, 1));
  } else if (mode === 'shot') {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(arg, Buffer.from(r.result.data, 'base64'));
    console.log('wrote ' + arg);
  } else {
    throw new Error('usage: cdp.js eval <file.js> | cdp.js shot <out.png>');
  }
  ws.close();
}

main().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
