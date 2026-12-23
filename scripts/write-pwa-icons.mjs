import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

function crc32(buffer) {
  let crc = ~0
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i]
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return ~crc >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBuffer = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
  return Buffer.concat([length, typeBuffer, data, crc])
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1
  const raw = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function setPixel(rgba, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return
  const index = (y * size + x) * 4
  rgba[index] = color[0]
  rgba[index + 1] = color[1]
  rgba[index + 2] = color[2]
  rgba[index + 3] = color[3]
}

function fillRect(rgba, size, x0, y0, x1, y1, color) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) setPixel(rgba, size, x, y, color)
  }
}

function drawIcon(size, inset) {
  const rgba = Buffer.alloc(size * size * 4)
  const bg = [26, 22, 17, 255]
  const gold = [237, 174, 73, 255]
  const dark = [15, 14, 11, 255]
  fillRect(rgba, size, 0, 0, size, size, bg)

  const pad = Math.round(size * inset)
  const inner = size - pad * 2
  fillRect(rgba, size, pad, pad, size - pad, size - pad, dark)

  const cx = size / 2
  const cy = size / 2
  const radius = inner * 0.28
  for (let y = pad; y < size - pad; y += 1) {
    for (let x = pad; x < size - pad; x += 1) {
      const dx = Math.abs(x + 0.5 - cx)
      const dy = Math.abs(y + 0.5 - cy)
      if (dx / radius + dy / radius <= 1) setPixel(rgba, size, x, y, gold)
    }
  }

  const bar = Math.max(2, Math.round(size * 0.035))
  fillRect(
    rgba,
    size,
    Math.round(cx - inner * 0.16),
    Math.round(cy - bar / 2),
    Math.round(cx + inner * 0.16),
    Math.round(cy + bar / 2),
    dark,
  )
  return encodePng(size, size, rgba)
}

mkdirSync(root, { recursive: true })
writeFileSync(join(root, 'pwa-192.png'), drawIcon(192, 0.08))
writeFileSync(join(root, 'pwa-512.png'), drawIcon(512, 0.08))
writeFileSync(join(root, 'pwa-512-maskable.png'), drawIcon(512, 0.18))
writeFileSync(join(root, 'apple-touch-icon.png'), drawIcon(180, 0.08))
console.log('wrote pwa icons')
