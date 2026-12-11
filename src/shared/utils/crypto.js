import CryptoJS from 'crypto-js'

// Mirrors the backend encryption middleware. Toggle with AES_ENCRYPTION_ENABLED
// in src/.env (same value as the backend). When false everything stays plain.
const env = import.meta.env

const pick = (...names) => names.map((name) => env[name]).find((value) => value !== undefined && value !== '')

// AES_ENCRYPTION_ENABLED: "true" | "false" force the mode; "auto" (default) detects it from the backend.
const FLAG = String(pick('AES_ENCRYPTION_ENABLED', 'VITE_AES_ENCRYPTION_ENABLED') ?? 'auto').trim().toLowerCase()
export const ENCRYPTION_FORCED = FLAG === 'true' || FLAG === 'false'

const STORAGE_KEY = 'aes_encryption_mode'
let mode = null // true | false | null (unknown)
let confirmed = ENCRYPTION_FORCED

try {
  if (ENCRYPTION_FORCED) mode = FLAG === 'true'
  else {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (saved === 'true' || saved === 'false') { mode = saved === 'true'; confirmed = true }
  }
} catch { /* storage unavailable */ }

export const hasKeys = () => Boolean(KEY_HEX && IV_HEX)

/** Current best knowledge of whether the backend encrypts. Unknown -> try encrypted first when keys exist. */
export function isEncryptionOn() {
  if (!hasKeys()) return false
  return mode === null ? true : mode
}

export const isModeConfirmed = () => confirmed

export function setEncryptionMode(value) {
  if (ENCRYPTION_FORCED) return
  mode = Boolean(value)
  confirmed = true
  try { sessionStorage.setItem(STORAGE_KEY, String(mode)) } catch { /* ignore */ }
}

const CIPHER = String(pick('APP_CIPHER', 'VITE_APP_CIPHER') ?? 'AES-256-CBC').toUpperCase()
const KEY_HEX = pick('DEFAULT_AES_ENCRYPTION_KEY', 'VITE_AES_ENCRYPTION_KEY')
const IV_HEX = pick('DEFAULT_AES_ENCRYPTION_IV', 'VITE_AES_ENCRYPTION_IV')

const KEY_BYTES = CIPHER === 'AES-128-CBC' ? 16 : 32

let cachedKey
let cachedIv
function getKeyIv() {
  if (!cachedKey) {
    if (!KEY_HEX || !IV_HEX) throw new Error('AES encryption is enabled but the key/IV are not configured.')
    if (KEY_HEX.length !== KEY_BYTES * 2) {
      throw new Error(`${CIPHER} needs a ${KEY_BYTES * 2}-character hex key.`)
    }
    if (IV_HEX.length !== 32) throw new Error('AES IV must be 32 hex characters.')
    cachedKey = CryptoJS.enc.Hex.parse(KEY_HEX)
    cachedIv = CryptoJS.enc.Hex.parse(IV_HEX)
  }
  return { key: cachedKey, iv: cachedIv }
}

const AES_OPTIONS = { mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }

/** UTF-8 string -> base64 ciphertext */
export function encryptText(plainText) {
  const { key, iv } = getKeyIv()
  return CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(String(plainText)), key, { iv, ...AES_OPTIONS }).toString()
}

/** base64 ciphertext -> UTF-8 string */
export function decryptText(cipherText) {
  const { key, iv } = getKeyIv()
  const bytes = CryptoJS.AES.decrypt(String(cipherText).trim(), key, { iv, ...AES_OPTIONS })
  const text = CryptoJS.enc.Utf8.stringify(bytes)
  if (!text && bytes.sigBytes > 0) throw new Error('Unable to decrypt the server response.')
  return text
}

const toWordArray = (buffer) => CryptoJS.lib.WordArray.create(new Uint8Array(buffer))

function fromWordArray(wordArray) {
  const { words, sigBytes } = wordArray
  const out = new Uint8Array(sigBytes)
  for (let i = 0; i < sigBytes; i += 1) out[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff
  return out
}

// ---- Images: AES-256-CTR, raw bytes, nonce = 16 zero bytes (matches backend attachment_encryption.py) ----
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp']

export function isImageFile(filename = '') {
  const lower = String(filename).toLowerCase().split('?')[0]
  return IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

const CTR_NONCE = CryptoJS.enc.Hex.parse('00'.repeat(16))

function ctrTransform(buffer) {
  const { key } = getKeyIv()
  // CTR is symmetric: the same operation encrypts and decrypts.
  const result = CryptoJS.AES.encrypt(toWordArray(buffer), key, {
    iv: CTR_NONCE,
    mode: CryptoJS.mode.CTR,
    padding: CryptoJS.pad.NoPadding,
  })
  return fromWordArray(result.ciphertext)
}

/** ArrayBuffer -> Uint8Array of encrypted bytes (same size as input). */
export const encryptImageBytes = (buffer) => ctrTransform(buffer)

/** ArrayBuffer -> Uint8Array of decrypted bytes. */
export const decryptImageBytes = (buffer) => ctrTransform(buffer)

/** JSON body -> `{ data: "<ciphertext>" }` */
export function encryptPayload(value) {
  return { data: encryptText(JSON.stringify(value)) }
}

/** True for the `{ data: "<ciphertext>" }` envelope produced by the backend. */
export function isEncryptedEnvelope(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && typeof value.data === 'string'
    && Object.keys(value).every((key) => ['data', 'encrypted'].includes(key))
}

/** Tries to decrypt an envelope. Returns { encrypted, value }; never throws. */
export function tryDecryptPayload(value) {
  if (!hasKeys() || !isEncryptedEnvelope(value)) return { encrypted: false, value }
  try {
    const parsed = JSON.parse(decryptText(value.data))
    if (parsed && typeof parsed === 'object') return { encrypted: true, value: parsed }
  } catch { /* not ciphertext */ }
  return { encrypted: false, value }
}

/** True when the bytes already start like a real image (JPEG/PNG/GIF/WEBP/BMP) - i.e. not encrypted. */
export function looksLikeImage(bytes) {
  const b = new Uint8Array(bytes.slice ? bytes.slice(0, 12) : bytes)
  const eq = (...sig) => sig.every((v, i) => b[i] === v)
  return eq(0xff, 0xd8, 0xff) || eq(0x89, 0x50, 0x4e, 0x47) || eq(0x47, 0x49, 0x46, 0x38)
    || eq(0x42, 0x4d) || (eq(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45)
}

/** Decrypts an envelope; anything else is returned untouched. */
export function decryptPayload(value) {
  if (!isEncryptedEnvelope(value)) return value
  const text = decryptText(value.data)
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

// Backend only encrypts image bytes in multipart uploads; set true if it also expects encrypted text fields.
const ENCRYPT_FORM_FIELDS = false

/** FormData -> FormData where image files are replaced by their encrypted bytes (name/type kept). */
export async function encryptFormData(formData) {
  const encrypted = new FormData()
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string') {
      encrypted.append(key, ENCRYPT_FORM_FIELDS ? encryptText(value) : value)
    } else if (isImageFile(value.name)) {
      const bytes = encryptImageBytes(await value.arrayBuffer())
      encrypted.append(key, new Blob([bytes], { type: value.type || 'application/octet-stream' }), value.name)
    } else {
      encrypted.append(key, value, value.name)
    }
  }
  return encrypted
}
