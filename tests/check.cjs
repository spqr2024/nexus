const { readdirSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
function run(cwd, ...args) {
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}
const tests = readdirSync(__dirname).filter(file => file.endsWith('.mjs')).sort()
for (const test of tests) run(root, '--experimental-vm-modules', path.join('tests', test))
for (const test of ['test.cjs', 'live.cjs']) run(path.join(root, 'workspace'), test)
console.log(`Passed ${tests.length} server scenarios and two Workspace checks.`)
