import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = process.cwd()
const STASH_DIR = path.join(ROOT, '.static-export-stash')

// Routes purement serveur (Vercel Serverless) et gros modèles OCR servis en ligne
// (exclus du bundle statique Capacitor/Tauri pour garder un APK léger < 40 Mo)
const SERVER_ONLY_ENTRIES = [
  { rel: path.join('app', 'api'), name: 'api' },
  { rel: path.join('app', 'manifest.webmanifest'), name: 'manifest.webmanifest' },
  { rel: path.join('public', 'model'), name: 'public-model' },
  { rel: path.join('public', 'tesseract'), name: 'public-tesseract' },
]

const moved = []

function sleepSync(ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    // court backoff synchrone pour les verrous Windows/OneDrive
  }
}

function safeMove(from, to) {
  let lastErr = null
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      renameSync(from, to)
      return
    } catch (err) {
      lastErr = err
      sleepSync(150 * (attempt + 1))
    }
  }
  throw lastErr
}

function restoreAll() {
  for (let i = moved.length - 1; i >= 0; i--) {
    const { orig, stash } = moved[i]
    if (existsSync(stash) && !existsSync(orig)) {
      try {
        safeMove(stash, orig)
      } catch (err) {
        console.error(`[build:static] Impossible de restaurer ${orig} depuis ${stash}:`, err)
      }
    }
  }
  moved.length = 0
  if (existsSync(STASH_DIR)) {
    try {
      rmSync(STASH_DIR, { recursive: true, force: true })
    } catch {}
  }
}

process.on('SIGINT', () => {
  restoreAll()
  process.exit(130)
})
process.on('SIGTERM', () => {
  restoreAll()
  process.exit(143)
})

let exitCode = 1

try {
  // Récupère une éventuelle interruption précédente
  if (existsSync(STASH_DIR)) {
    for (const entry of SERVER_ONLY_ENTRIES) {
      const orig = path.join(ROOT, entry.rel)
      const stash = path.join(STASH_DIR, entry.name)
      if (existsSync(stash) && !existsSync(orig)) {
        safeMove(stash, orig)
      }
    }
    rmSync(STASH_DIR, { recursive: true, force: true })
  }

  mkdirSync(STASH_DIR, { recursive: true })

  for (const entry of SERVER_ONLY_ENTRIES) {
    const orig = path.join(ROOT, entry.rel)
    const stash = path.join(STASH_DIR, entry.name)
    if (existsSync(orig)) {
      safeMove(orig, stash)
      moved.push({ orig, stash })
    }
  }

  // Nettoie entièrement .next avant le build statique (évite les types périmés et les jonctions Turbopack Windows)
  const nextDir = path.join(ROOT, '.next')
  if (existsSync(nextDir)) {
    rmSync(nextDir, { recursive: true, force: true })
  }

  console.log('[build:static] Export statique Capacitor/Tauri (routes serveur Vercel mises de côté temporairement)…')

  const isWin = process.platform === 'win32'
  const result = spawnSync(
    isWin ? 'npx.cmd' : 'npx',
    ['next', 'build'],
    {
      cwd: ROOT,
      stdio: 'inherit',
      shell: isWin,
      env: {
        ...process.env,
        STATIC_EXPORT: 'true',
      },
    }
  )

  exitCode = typeof result.status === 'number' ? result.status : 1
} finally {
  restoreAll()
}

process.exit(exitCode)
