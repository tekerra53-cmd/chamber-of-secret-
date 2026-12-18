export type LocalE2EIdentity = {
  privateKey: CryptoKey;
  publicKey: JsonWebKey;
  publicKeyJson: string;
};

type StoredE2EIdentity = {
  privateKey: CryptoKey;
  publicKey: JsonWebKey;
};

function openKeyDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open("omoplay-e2e-keys", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("identities");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Could not open this device's encryption key store."));
  });
}

async function readStoredIdentity(userId: string): Promise<StoredE2EIdentity | null> {
  const database = await openKeyDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction("identities", "readonly")
        .objectStore("identities")
        .get(userId);
      request.onsuccess = () => resolve((request.result as StoredE2EIdentity | undefined) ?? null);
      request.onerror = () => reject(new Error("Could not read this device's encryption key."));
    });
  } finally {
    database.close();
  }
}

async function saveStoredIdentity(userId: string, identity: StoredE2EIdentity) {
  const database = await openKeyDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("identities", "readwrite");
      transaction.objectStore("identities").put(identity, userId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error("Could not save this device's encryption key."));
      transaction.onabort = () => reject(new Error("Could not save this device's encryption key."));
    });
  } finally {
    database.close();
  }
}

function samePublicKey(left: JsonWebKey, right: JsonWebKey) {
  return left.kty === right.kty
    && left.crv === right.crv
    && left.x === right.x
    && left.y === right.y;
}

export function parsePublicKey(value: string): JsonWebKey {
  let key: JsonWebKey;
  try {
    key = JSON.parse(value) as JsonWebKey;
  } catch {
    throw new Error("This member's encryption key is invalid.");
  }
  if (key.kty !== "EC" || key.crv !== "P-256" || !key.x || !key.y || key.d) {
    throw new Error("This member's encryption key is invalid.");
  }
  return key;
}

export async function publicKeyFingerprint(publicKey: JsonWebKey) {
  const key = parsePublicKey(JSON.stringify(publicKey));
  const canonicalKey = `P-256:${key.x}:${key.y}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalKey));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .match(/.{1,4}/g)
    ?.join(" ") ?? "";
}

export async function loadOrCreateE2EIdentity(
  userId: string,
  registeredPublicKey: string | null,
): Promise<LocalE2EIdentity> {
  const stored = await readStoredIdentity(userId);

  if (stored) {
    if (!stored.privateKey || stored.privateKey.type !== "private" || !stored.publicKey?.x || !stored.publicKey.y) {
      throw new Error("Your local encryption key is incomplete.");
    }
    if (registeredPublicKey) {
      const registered = parsePublicKey(registeredPublicKey);
      if (!samePublicKey(stored.publicKey, registered)) {
        throw new Error("This device's encryption key does not match your account key.");
      }
    }
    return {
      privateKey: stored.privateKey,
      publicKey: stored.publicKey,
      publicKeyJson: JSON.stringify(stored.publicKey),
    };
  }

  if (registeredPublicKey) {
    throw new Error("Your existing encryption key is only available on the device where it was created. Messages cannot be restored on this device.");
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"],
  );
  const [privateKey, publicKey] = await Promise.all([
    crypto.subtle.exportKey("jwk", keyPair.privateKey),
    crypto.subtle.exportKey("jwk", keyPair.publicKey),
  ]);
  const privateCryptoKey = await crypto.subtle.importKey(
    "jwk",
    privateKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey"],
  );
  const publicKeyJson = JSON.stringify(publicKey);
  await saveStoredIdentity(userId, { privateKey: privateCryptoKey, publicKey });
  return { privateKey: privateCryptoKey, publicKey, publicKeyJson };
}

async function deriveConversationKey(privateKey: CryptoKey, peerPublicKey: JsonWebKey) {
  const importedPeerKey = await crypto.subtle.importKey(
    "jwk",
    parsePublicKey(JSON.stringify(peerPublicKey)),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  return crypto.subtle.deriveKey(
    { name: "ECDH", public: importedPeerKey },
    privateKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

export async function encryptDirectMessage(
  plaintext: string,
  identity: LocalE2EIdentity,
  peerPublicKey: JsonWebKey,
) {
  const key = await deriveConversationKey(identity.privateKey, peerPublicKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv) };
}

export async function decryptDirectMessage(
  ciphertext: string,
  iv: string,
  identity: LocalE2EIdentity,
  peerPublicKey: JsonWebKey,
) {
  const key = await deriveConversationKey(identity.privateKey, peerPublicKey);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv) },
    key,
    fromBase64(ciphertext),
  );
  return new TextDecoder().decode(plaintext);
}
