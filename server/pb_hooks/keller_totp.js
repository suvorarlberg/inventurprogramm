// Einmal-Codes (TOTP, RFC 6238) für die Anmeldung mit zweitem Faktor, wie in Authenticator-Apps
// (Google Authenticator, Microsoft Authenticator, Aegis, 1Password …): SHA-1, 6 Ziffern, alle 30 Sekunden.
// Reines JavaScript, weil PocketBase 0.22 kein HMAC über Bytes anbietet. Wird von keller_twofactor.pb.js
// geladen und in der App mit Vitest gegen die Testwerte aus RFC 6238 geprüft
// (2_code/src/__tests__/serverTotp.test.ts).

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD = 30;
const DIGITS = 6;

/** Base32 (wie im QR-Code der Authenticator-Apps) in Bytes */
function base32ToBytes(text) {
  const clean = String(text || "")
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, "");
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (let i = 0; i < clean.length; i++) {
    value = (value << 5) | BASE32.indexOf(clean[i]);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return bytes;
}

function rotl(x, n) {
  return (x << n) | (x >>> (32 - n));
}

/** SHA-1 über ein Byte-Array, Ergebnis als Byte-Array */
function sha1(bytes) {
  const msg = bytes.slice();
  const bitLength = bytes.length * 8;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  const high = Math.floor(bitLength / 0x100000000);
  const low = bitLength >>> 0;
  msg.push((high >>> 24) & 0xff, (high >>> 16) & 0xff, (high >>> 8) & 0xff, high & 0xff);
  msg.push((low >>> 24) & 0xff, (low >>> 16) & 0xff, (low >>> 8) & 0xff, low & 0xff);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array(80);
  for (let off = 0; off < msg.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = (msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3];
    }
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f;
      let k;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const t = (rotl(a, 5) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = t;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }
  const out = [];
  for (const h of [h0, h1, h2, h3, h4]) {
    out.push((h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff);
  }
  return out;
}

function hmacSha1(key, message) {
  let k = key.length > 64 ? sha1(key) : key.slice();
  while (k.length < 64) k.push(0);
  const inner = sha1(k.map((b) => b ^ 0x36).concat(message));
  return sha1(k.map((b) => b ^ 0x5c).concat(inner));
}

/** Der Code für einen Zeitschritt (Sekunden seit 1970 geteilt durch 30) */
function codeForStep(secret, step) {
  const counter = [];
  let rest = step;
  for (let i = 0; i < 8; i++) {
    counter.unshift(rest % 256);
    rest = Math.floor(rest / 256);
  }
  const hash = hmacSha1(base32ToBytes(secret), counter);
  const offset = hash[19] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    (hash[offset + 1] << 16) |
    (hash[offset + 2] << 8) |
    hash[offset + 3];
  let code = String(binary % Math.pow(10, DIGITS));
  while (code.length < DIGITS) code = "0" + code;
  return code;
}

/**
 * Prüft einen eingegebenen Code. Erlaubt einen Schritt Abweichung der Uhr. Ein Code gilt nur einmal:
 * Schritte bis einschließlich lastStep werden abgelehnt. Gibt den Zeitschritt zurück oder -1.
 */
function verifyCode(secret, code, nowMs, lastStep) {
  const clean = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return -1;
  const current = Math.floor(nowMs / 1000 / PERIOD);
  for (const step of [current - 1, current, current + 1]) {
    if (step > (lastStep || 0) && codeForStep(secret, step) === clean) return step;
  }
  return -1;
}

/** Adresse für den QR-Code, den Authenticator-Apps einlesen */
function otpauthUri(secret, account, issuer) {
  const label = encodeURIComponent(issuer + ":" + account);
  return (
    "otpauth://totp/" +
    label +
    "?secret=" +
    secret +
    "&issuer=" +
    encodeURIComponent(issuer) +
    "&algorithm=SHA1&digits=" +
    DIGITS +
    "&period=" +
    PERIOD
  );
}

module.exports = { BASE32, PERIOD, base32ToBytes, sha1, codeForStep, verifyCode, otpauthUri };
