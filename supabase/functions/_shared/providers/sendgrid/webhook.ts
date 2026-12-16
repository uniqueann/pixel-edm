import type { VerifiedWebhook, VerifyWebhookInput } from "../types.ts";

const signatureHeader = "x-twilio-email-event-webhook-signature";
const timestampHeader = "x-twilio-email-event-webhook-timestamp";
const maximumTimestampSkewMs = 5 * 60 * 1_000;

function decodeBase64(value: string, errorCode: string) {
  const normalized = value.trim();
  if (!normalized || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error(errorCode);
  }
  let binary: string;
  try {
    binary = atob(normalized);
  } catch {
    throw new Error(errorCode);
  }
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function assertTimestamp(timestamp: string, now = Date.now()) {
  if (!/^\d{1,16}$/.test(timestamp))
    throw new Error("SENDGRID_TIMESTAMP_INVALID");
  const parsed = Number(timestamp) * 1_000;
  if (!Number.isFinite(parsed)) throw new Error("SENDGRID_TIMESTAMP_INVALID");
  if (Math.abs(now - parsed) > maximumTimestampSkewMs)
    throw new Error("SENDGRID_TIMESTAMP_EXPIRED");
}

/** 规范化 SendGrid ECDSA P-256 SPKI 公钥（支持 PEM 或单行 Base64）。 */
export function normalizeSendGridPublicKeyDer(raw: string): Uint8Array {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("SENDGRID_WEBHOOK_KEY_MISSING");
  const stripped = trimmed
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  return decodeBase64(stripped, "SENDGRID_WEBHOOK_KEY_INVALID");
}

function readDerIntTo32Bytes(der: Uint8Array, offset: number) {
  if (offset + 2 > der.length || der[offset] !== 0x02)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const length = der[offset + 1];
  if (length < 1 || length > 33 || offset + 2 + length > der.length)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const bytes = der.subarray(offset + 2, offset + 2 + length);
  // ASN.1 INTEGER 不允许负数或冗余前导 0x00。
  if ((bytes[0] & 0x80) !== 0) throw new Error("SENDGRID_SIGNATURE_INVALID");
  if (bytes.length > 1 && bytes[0] === 0x00 && (bytes[1] & 0x80) === 0)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const unsigned =
    bytes.length > 1 && bytes[0] === 0x00 ? bytes.subarray(1) : bytes;
  if (unsigned.length > 32) throw new Error("SENDGRID_SIGNATURE_INVALID");
  const padded = new Uint8Array(32);
  padded.set(unsigned, 32 - unsigned.length);
  return { padded, nextOffset: offset + 2 + length };
}

/** 将 ASN.1 DER 格式 ECDSA P-256 签名转为 WebCrypto 所需的 64 字节 IEEE P1363 (r || s)。 */
export function derToP1363(der: Uint8Array): Uint8Array {
  if (der.length < 8 || der[0] !== 0x30)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const seqLength = der[1];
  if (seqLength >= 0x80 || 2 + seqLength !== der.length)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const r = readDerIntTo32Bytes(der, 2);
  const s = readDerIntTo32Bytes(der, r.nextOffset);
  if (s.nextOffset !== der.length)
    throw new Error("SENDGRID_SIGNATURE_INVALID");
  const p1363 = new Uint8Array(64);
  p1363.set(r.padded, 0);
  p1363.set(s.padded, 32);
  return p1363;
}

export async function verifySendGridWebhookSignature(input: {
  publicKeyPem: string;
  rawBody: string;
  signature: string;
  timestamp: string;
  now?: number;
}) {
  assertTimestamp(input.timestamp, input.now);
  const keyDer = normalizeSendGridPublicKeyDer(input.publicKeyPem);
  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      "spki",
      new Uint8Array(keyDer),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
  } catch {
    throw new Error("SENDGRID_WEBHOOK_KEY_INVALID");
  }
  const derSignature = decodeBase64(
    input.signature,
    "SENDGRID_SIGNATURE_INVALID",
  );
  const p1363Signature = derToP1363(derSignature);
  const signedPayload = new TextEncoder().encode(
    `${input.timestamp}${input.rawBody}`,
  );
  const verified = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    new Uint8Array(p1363Signature),
    signedPayload,
  );
  if (!verified) throw new Error("SENDGRID_SIGNATURE_INVALID");
}

export async function verifySendGridWebhook(
  input: VerifyWebhookInput,
): Promise<VerifiedWebhook> {
  const signature = input.headers.get(signatureHeader);
  const timestamp = input.headers.get(timestampHeader);
  if (!signature || !timestamp)
    throw new Error("SENDGRID_SIGNATURE_HEADERS_MISSING");

  const publicKeyPem =
    typeof input.providerConfig.event_webhook_public_key === "string"
      ? input.providerConfig.event_webhook_public_key.trim()
      : "";
  await verifySendGridWebhookSignature({
    publicKeyPem,
    rawBody: input.rawBody,
    signature,
    timestamp,
    now: input.now,
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    throw new Error("INVALID_JSON");
  }
  if (!Array.isArray(parsed) || !parsed.length) throw new Error("INVALID_JSON");

  return {
    kind: "notification",
    payload: parsed,
  };
}
