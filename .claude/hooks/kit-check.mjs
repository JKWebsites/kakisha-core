// PreToolUse hook for Bash: before `git push`, make sure the kit (CLAUDE.md, docs/) was
// considered. Blocks (exit 2) when code changed but no kit file changed and no
// "Kit: no-update-needed" line is in a commit message or in this command.
import { execSync } from 'node:child_process'

let raw = ''
for await (const chunk of process.stdin) raw += chunk
let cmd = ''
try {
  cmd = JSON.parse(raw).tool_input?.command ?? ''
} catch {
  process.exit(0)
}
if (!/\bgit\s+(-C\s+\S+\s+)?push\b/.test(cmd)) process.exit(0)

const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd()
const run = (c) => execSync(c, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

try {
  const branch = run('git rev-parse --abbrev-ref HEAD')
  if (branch === 'main') process.exit(0) // releases are merges, handled by the owner's request
  let base
  try {
    base = run('git rev-parse --abbrev-ref --symbolic-full-name @{u}')
  } catch {
    base = `origin/${branch}`
  }
  run(`git rev-parse --verify ${base}`)

  // Working tree vs the remote branch, so a commit made earlier in the same command counts.
  const files = new Set(
    [run(`git diff --name-only ${base}`), run('git ls-files --others --exclude-standard')]
      .join('\n')
      .split('\n')
      .filter(Boolean),
  )
  const isCode = (f) =>
    /^(src\/|supabase\/|android\/app\/src\/)/.test(f) || /^(capacitor\.config\.ts|netlify\.toml|package\.json)$/.test(f)
  const isKit = (f) => f === 'CLAUDE.md' || f.startsWith('docs/')
  const codeChanged = [...files].some(isCode)
  const kitChanged = [...files].some(isKit)
  if (!codeChanged || kitChanged) process.exit(0)

  const marker = /^Kit:\s*no-update-needed/im
  const messages = run(`git log --format=%B ${base}..HEAD`)
  if (marker.test(messages) || /Kit:\s*no-update-needed/i.test(cmd)) process.exit(0)

  console.error(
    [
      'Kit check: code changed but CLAUDE.md and docs/ were not updated in this push.',
      'Review what changed and update the kit where it applies:',
      '  - docs/ARCHITECTURE.md: roles, statuses, dates, money logic, tables, notifications, source map',
      '  - docs/RUNBOOK.md: how to test, run SQL, deploy, build the APK, decisions on record',
      '  - CLAUDE.md: owner rules, workflow, safety, conventions',
      'Commit the kit changes (same push). If nothing in the kit is affected, add a commit whose message',
      'contains the line "Kit: no-update-needed", then push again.',
    ].join('\n'),
  )
  process.exit(2)
} catch {
  process.exit(0) // never block on a hook problem (no upstream, not a repo, ...)
}
