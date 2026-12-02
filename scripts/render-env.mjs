import { readFileSync } from 'node:fs'

const { Parameters } = JSON.parse(readFileSync(0, 'utf8'))

for (const { Name, Value } of Parameters) {
  const key = Name.split('/').pop()
  if (!/^[A-Z][A-Z0-9_]*$/.test(key)) continue
  if (Value.includes("'")) {
    throw new Error(`${Name} 값에 작은따옴표(')가 있어 .env에 쓸 수 없습니다`)
  }
  console.log(`${key}='${Value}'`)
}
