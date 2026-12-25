// Tests that an update is only opened when it matches its SHA-256. Runs offline: GitHub is faked.
//
// Usage: node scripts/test-updater.js
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

const NAME = `Hilal-Setup-99.0.${process.pid}.exe`;
const INSTALLER = crypto.randomBytes(300000);
const SHA = crypto.createHash('sha256').update(INSTALLER).digest('hex');
const WRONG = 'a'.repeat(64);
let release = {};
https.get = (url, _opts, done) => {
  const body = url.includes('api.github.com') ? Buffer.from(JSON.stringify(release)) : INSTALLER;
  setImmediate(() => done(Object.assign(Readable.from([body]), { statusCode: 200, headers: { 'content-length': body.length } })));
  return Object.assign(new EventEmitter(), { setTimeout() {}, destroy() {} });
};
const updater = require('../src/main/updater');

const file = path.join(os.tmpdir(), NAME);
let failed = 0;
async function test(label, { notes = '', digest = null }, want) {
  release = { tag_name: 'v99.0.0', body: notes, html_url: 'x', assets: [{ name: NAME, size: INSTALLER.length, digest, browser_download_url: 'https://example.invalid/x' }] };
  let result = 'opened';
  try {
    const got = await updater.download(await updater.check('1.0.0'), () => {});
    if (!fs.readFileSync(got).equals(INSTALLER)) result = 'damaged';
  } catch (err) {
    result = fs.existsSync(file) ? `refused, but the file was left behind: ${err.message}` : 'refused';
  }
  fs.rmSync(file, { force: true });
  console.log(`${result === want ? 'PASS' : 'FAIL'}  ${label}: ${result}`);
  if (result !== want) failed++;
}

(async () => {
  await test('right SHA-256 in the release notes', { notes: `SHA-256: \`${SHA.toUpperCase()}\`` }, 'opened');
  await test('wrong SHA-256 in the release notes', { notes: `SHA-256: ${WRONG}`, digest: `sha256:${SHA}` }, 'refused');
  await test("only GitHub's own SHA-256, right", { digest: `sha256:${SHA}` }, 'opened');
  await test("only GitHub's own SHA-256, wrong", { digest: `sha256:${WRONG}` }, 'refused');
  await test('no SHA-256 at all', {}, 'refused');
  console.log(failed ? `\n${failed} updater test(s) failed` : '\nAll updater tests passed');
  process.exit(failed ? 1 : 0);
})();
