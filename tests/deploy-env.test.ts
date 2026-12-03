import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it } from 'vitest'

const directory = mkdtempSync(join(tmpdir(), 'moving-deploy-env-'))
const file = join(directory, '.env')

afterAll(() => {
  rmSync(directory, { recursive: true, force: true })
})

function checkFile(contents: string, target?: string) {
  writeFileSync(file, contents)
  const args = ['scripts/check-deploy-env.mjs', file]
  if (target) args.push(target)
  return spawnSync(process.execPath, args, { encoding: 'utf8' })
}

it.each(["PORT='4000'", "NODE_ENV='development'\nPORT='4000'"])(
  '운영 배포 대상에 production 설정이 없으면 실패한다',
  (contents) => {
    const result = checkFile(contents, 'prod')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('NODE_ENV=production')
  },
)

it('운영 릴리스 파일에 설정한 포트를 반환한다', () => {
  const result = checkFile("NODE_ENV='production'\nPORT='4100'", 'prod')

  expect(result.status).toBe(0)
  expect(result.stdout).toBe('4100')
})

it('롤백할 때 이전 릴리스의 따옴표 없는 포트도 읽는다', () => {
  const result = checkFile('PORT=4000')

  expect(result.status).toBe(0)
  expect(result.stdout).toBe('4000')
})

it.each(['', '0', '65536', '4000x'])(
  '배포할 수 없는 포트 %j를 거부한다',
  (port) => {
    const result = checkFile(`PORT='${port}'`, 'dev')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('PORT')
  },
)
