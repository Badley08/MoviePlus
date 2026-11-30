/**
 * gate.js — Vérification des codes d'accès par empreinte SHA-256 (insensible à la casse)
 */

// Empreintes SHA-256 des codes autorisés (normalisés en minuscules)
const ALLOWED_CODE_HASHES = new Set([
  '7d670f7dcf697b5e8006de37aedcc2a22f5ab5f76a096c6bb0b9217eeb4ae5b8', // karlito
  'e81dfe69841ad2f7b5790b63e998f0febaf3b29acd732881975130761b98e2c7', // king
  'eda15ce4834ac303532bc6973df5ff8a5deb75d7dfceb9fc2cdf1bb450a01cf5', // strong
  '90e0b65fd72b99cbaa8bce0a8ff044a6610df41e9eff6d0c1b3b7b8053c06cc2', // movieplus
])

export async function sha256Hex(text) {
  const normalized = String(text || '').trim().toLowerCase()
  const data = new TextEncoder().encode(normalized)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function verifyAccessCode(input) {
  const normalized = String(input || '').trim().toLowerCase()
  if (!normalized) return false
  const hash = await sha256Hex(normalized)
  return ALLOWED_CODE_HASHES.has(hash)
}
