// A made-up company with a mail server that really signs, for the practice page,
// the tests and the testnet run. Headers follow what Google Workspace sends.
import { signedPart, readEmail, subjectLength, subjectOf } from "./email.mjs";
import { toBase64 } from "./seal.mjs";

const encode = (text) => new TextEncoder().encode(text);
const letters = (length) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[byte % 62]).join("");
const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

export async function openCompany(domain) {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]);
  const { n } = await crypto.subtle.exportKey("jwk", publicKey);
  const modulus = Uint8Array.from(atob(n.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

  /** Sends an email from the company to somebody outside it. */
  async function send({ from, to, subject, body = "", date = new Date() }) {
    const bodyHash = new Uint8Array(await crypto.subtle.digest("SHA-256", encode(`${body}\r\n`)));
    const seconds = Math.floor(date / 1000);
    const headers = [
      { name: "MIME-Version", value: " 1.0" },
      { name: "From", value: ` ${from}` },
      { name: "Date", value: ` ${date.toUTCString().replace("GMT", "+0000")}` },
      { name: "Message-ID", value: ` <CA${letters(1)}+${letters(47)}@mail.gmail.com>` },
      { name: "Subject", value: ` ${subject}` },
      { name: "To", value: ` ${to}` },
      { name: "Content-Type", value: ` multipart/alternative; boundary="000000000000${letters(16).toLowerCase()}"` },
    ];
    const stamp = {
      name: "DKIM-Signature",
      value: ` v=1; a=rsa-sha256; c=relaxed/relaxed;\r\n        d=${domain}; s=google; t=${seconds}; x=${seconds + 604800}; darn=mail.example;\r\n        h=to:subject:message-id:date:from:mime-version:from:to:cc:subject\r\n         :date:message-id:reply-to;\r\n        bh=${toBase64(bodyHash)};\r\n        b=`,
    };
    const signed = signedPart(headers.map(({ name, value }) => ({ name: name.toLowerCase(), value })), { name: "dkim-signature", value: stamp.value });
    const signature = toBase64(new Uint8Array(await crypto.subtle.sign(RSA, privateKey, signed)));
    stamp.value += signature.match(/.{1,70}/g).join("\r\n         ");
    return `${[stamp, ...headers].map(({ name, value }) => `${name}:${value}`).join("\r\n")}\r\n\r\n${body}\r\n`;
  }

  /** The email a reporter sends themselves: first a plain one to learn the size, then one that fits. */
  async function sendNumber({ from, to, number }) {
    const earlier = readEmail(await send({ from, to, subject: "Photos from Sunday" }));
    return send({ from, to, subject: subjectOf(number, subjectLength(earlier)) });
  }

  return { domain, modulus, send, sendNumber };
}

