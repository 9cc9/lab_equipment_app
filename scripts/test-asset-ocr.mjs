/**
 * 本地测试 OCR：node scripts/test-asset-ocr.mjs [图片路径]
 */
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { createWorker } from 'tesseract.js'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const imagePath = process.argv[2] || path.join(__dirname, '../test-label.png')

const STRICT_ASSET_CODE = /^S[1-9][0-9]{6}$/
const FIVE_PREFIX_CODE = /^5[1-9][0-9]{6}$/
const MIN_WORD_CONFIDENCE = 40
const MIN_SYMBOL_CONFIDENCE = 70
const MIN_SYMBOL_AVG_CONFIDENCE = 80

const normalizeToken = (text) => (
  (text || '')
    .replace(/\s/g, '')
    .replace(/[oO~©]/g, '0')
    .replace(/[lI|]/g, '1')
    .replace(/[^S0-9]/gi, '')
    .toUpperCase()
)

const toAssetCode = (token) => {
  const normalized = normalizeToken(token)
  if (!normalized) return null
  if (STRICT_ASSET_CODE.test(normalized)) return normalized
  if (FIVE_PREFIX_CODE.test(normalized)) return `S${normalized.slice(1)}`
  const embedded = normalized.match(/5([1-9][0-9]{6})/)
  if (embedded) return `S${embedded[1]}`
  return null
}

const extractCodeFromSymbols = (symbols) => {
  const tokens = (symbols || [])
    .map((symbol) => ({
      text: normalizeToken(symbol.text),
      confidence: symbol.confidence || 0,
    }))
    .filter((symbol) => symbol.text.length === 1)

  for (let index = 0; index <= tokens.length - 8; index += 1) {
    const slice = tokens.slice(index, index + 8)
    const raw = slice.map((symbol) => symbol.text).join('')
    const code = toAssetCode(raw)
    if (!code) continue
    const confidences = slice.map((symbol) => symbol.confidence)
    const minConfidence = Math.min(...confidences)
    const avgConfidence = confidences.reduce((sum, value) => sum + value, 0) / confidences.length
    if (minConfidence >= MIN_SYMBOL_CONFIDENCE && avgConfidence >= MIN_SYMBOL_AVG_CONFIDENCE) {
      return { code, minConfidence, avgConfidence }
    }
  }
  return null
}

const pickBest = (data) => {
  const fromSymbols = extractCodeFromSymbols(data.symbols)
  if (fromSymbols) return fromSymbols

  for (const word of data.words || []) {
    const code = toAssetCode(word.text)
    if (code && normalizeToken(word.text).length === 8 && word.confidence >= MIN_WORD_CONFIDENCE) {
      return { code, minConfidence: word.confidence, avgConfidence: word.confidence }
    }
  }
  return null
}

async function main() {
  if (!fs.existsSync(imagePath)) {
    console.error('Image not found:', imagePath)
    process.exit(1)
  }

  const meta = await sharp(imagePath).metadata()
  const { width: w, height: h } = meta
  const region = {
    left: Math.floor(w * 0.1),
    top: Math.floor(h * 0.68),
    width: Math.floor(w * 0.8),
    height: Math.floor(h * 0.2),
  }

  const buf = await sharp(imagePath)
    .extract(region)
    .grayscale()
    .linear(1.75, -85)
    .resize({ width: region.width * 4 })
    .png()
    .toBuffer()

  const worker = await createWorker('eng')
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '8' })
    const { data } = await worker.recognize(buf)
    console.log('raw:', JSON.stringify(data.text.trim()))
    console.log('words:', data.words?.map((w) => `${w.text}:${w.confidence.toFixed(1)}`).join(' | '))
    console.log('symbols:', data.symbols?.map((s) => `${s.text}:${s.confidence.toFixed(1)}`).join(' '))
    const result = pickBest(data)
    console.log(result
      ? `\n✅ ${result.code} (min=${result.minConfidence.toFixed(1)}, avg=${result.avgConfidence.toFixed(1)})`
      : '\n❌ 未识别')
  } finally {
    await worker.terminate()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
