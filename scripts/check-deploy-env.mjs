import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const [file, target] = process.argv.slice(2)
const { NODE_ENV, PORT } = parseEnv(readFileSync(file, 'utf8'))

if (target === 'prod' && NODE_ENV !== 'production') {
  throw new Error('운영 배포에는 NODE_ENV=production이 필요합니다')
}

if (!/^[0-9]+$/.test(PORT ?? '') || Number(PORT) < 1 || Number(PORT) > 65535) {
  throw new Error('PORT는 1~65535 사이의 정수여야 합니다')
}

process.stdout.write(PORT)
