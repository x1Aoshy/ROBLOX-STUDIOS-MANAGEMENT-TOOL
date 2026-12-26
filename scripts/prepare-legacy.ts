// Local only. Use an offline folder excluded from source control for ALL inputs and outputs.
// npx --no-install tsx scripts/prepare-legacy.ts --help
import { readFile, stat, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { games, kinds, platforms, priorities } from '../lib/model'

const help = `Prepare an offline GoBig issue review. Nothing is sent or executed.

  --bugs bugs.json and/or --tasks tasks.json     Raw row arrays, one export per table
  --map map.json                                Optional explicit assignments
  --review review.json                          Optional new file. Omit for a dry run

  Example map: [{"source":"bug_reports","id":42,"game":"10778548401"}]
  Sources: bug_reports, tasks. Unmapped issues retain game = null.
  Universes: ${games.map((g) => g.id + ' (' + g.name + ')').join(', ')}

Use a private offline directory. Files are never overwritten.
Review free text and remove private details manually before sharing anything.`

const source = z.enum(['bug_reports', 'tasks'])
const id = z.number().int().positive().safe()
const game = z.enum(games.map((g) => g.id))
const mappings = z.array(z.strictObject({ source, id, game }))
const rawText = z
  .string()
  .trim()
  .refine((value) => !value.includes('\0') && value.isWellFormed())
const text = (min: number, max: number) =>
  rawText.refine((value) => {
    const length = Array.from(value).length
    return length >= min && length <= max
  })
const dateTime = z.iso
  .datetime({ offset: true })
  .refine((v) => !v.startsWith('0000-') && Number.isFinite(Date.parse(v)))
const base = {
  id,
  title: text(3, 140),
  description: text(0, 4000).nullish(),
  status: rawText,
  createdAt: rawText.nullish(),
  createdat: rawText.nullish(),
  created_at: rawText.nullish(),
}
// Intentionally strip every other field, including identities, comments, files and timelines.
// Legacy types: legacy/lib/types.ts (BugReport and Task), including raw lower-case columns.
const priority = z.enum([...priorities, 'Moderate'])
const bug = z.object({
  ...base,
  type: z.enum(['Bug', 'Feedback']).nullish(),
  severity: priority.nullish(),
  platform: z.enum(platforms).nullish(),
})
const task = z.object({
  ...base,
  priority: priority.nullish(),
  dueDate: rawText.nullish(),
  duedate: rawText.nullish(),
  due_date: rawText.nullish(),
})
const issue = z.strictObject({
  ref: z.string().regex(/^(bug_reports|tasks):[1-9][0-9]*$/),
  kind: z.enum(kinds),
  title: text(3, 140),
  description: text(0, 4000),
  oldStatus: text(1, 100),
  priority: z.enum(priorities),
  platform: z.enum(platforms),
  reported: dateTime.nullable(),
  dueDate: z.iso.date().nullable(),
  ticket: z.null(),
  game: game.nullable(),
})
type Prepared = z.infer<typeof issue>
type Assignment = z.infer<typeof mappings>[number]
const key = (row: Pick<Assignment, 'source' | 'id'>) => row.source + ':' + row.id
function check<T>(schema: z.ZodType<T>, input: unknown, label: string) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    const problem = parsed.error.issues[0]
    throw new Error(
      label + ' is invalid' + (problem.path.length ? ' at ' + problem.path.join('.') : '') + '.',
    )
  }
  return parsed.data
}
function unique(rows: Assignment[]) {
  const map = new Map<string, Assignment>()
  for (const row of rows) {
    const ref = key(row)
    if (map.has(ref)) throw new Error('Duplicate assignment or issue for ' + ref + '.')
    map.set(ref, row)
  }
  return map
}
function alias(label: string, ...values: (string | undefined | null)[]) {
  const present = values.filter((v): v is string => v != null && v !== '')
  if (new Set(present).size > 1) throw new Error('Conflicting columns for ' + label + '.')
  return present[0]
}
function timestamp(input: string, label: string) {
  // Postgres may use a space separator and +00 or +0000 offsets. Never infer a timezone.
  const normalized = input
    .replace(' ', 'T')
    .replace(/([+-]\d\d)$/, '$1:00')
    .replace(/([+-]\d\d)(\d\d)$/, '$1:$2')
  return check(dateTime, normalized, label)
}

export function prepareLegacy(input: unknown, map: unknown = []): Prepared[] {
  const tables = check(
    z.strictObject({
      bug_reports: z.array(z.unknown()).optional(),
      tasks: z.array(z.unknown()).optional(),
    }),
    input,
    'Exports',
  )
  const targets = unique(check(mappings, map, 'Map'))
  const seen = new Set<string>()
  const issues: Prepared[] = []
  for (const source of ['bug_reports', 'tasks'] as const) {
    for (const [index, raw] of (tables[source] ?? []).entries()) {
      const label = source + ' row ' + (index + 1)
      // Tasks are staff-only. Stop before accidentally publishing a swapped export.
      const wrongFields =
        source === 'bug_reports'
          ? [
              'devid',
              'priority',
              'duedate',
              'feedback',
              'progressmessage',
              'devfiles',
              'adminfiles',
              'timeline',
            ]
          : ['severity', 'reporterid', 'admincomment', 'adminid', 'type', 'platform', 'files']
      if (
        raw &&
        typeof raw === 'object' &&
        Object.keys(raw).some((k) => wrongFields.includes(k.toLowerCase().replaceAll('_', '')))
      ) {
        throw new Error(label + ' has columns from the other table. Verify the source.')
      }
      const row = source === 'tasks' ? check(task, raw, label) : check(bug, raw, label)
      const ref = key({ source, id: row.id })
      const target = targets.get(ref)
      if (seen.has(ref)) throw new Error('Duplicate export for ' + ref + '.')
      seen.add(ref)
      targets.delete(ref)
      const created = alias(ref + ' creation', row.createdAt, row.createdat, row.created_at)
      const taskRow = source === 'tasks' ? (row as z.infer<typeof task>) : undefined
      const bugRow = source === 'bug_reports' ? (row as z.infer<typeof bug>) : undefined
      const level = taskRow?.priority ?? bugRow?.severity

      issues.push(
        check(
          issue,
          {
            ref,
            kind: taskRow ? 'Task' : (bugRow?.type ?? 'Bug'),
            title: row.title,
            description: row.description ?? '',
            oldStatus: row.status,
            priority: !level || level === 'Moderate' ? 'Medium' : level,
            platform: bugRow?.platform ?? 'All',
            reported: created ? timestamp(created, ref + ' creation') : null,
            ticket: null,
            game: target?.game ?? null,
            dueDate: taskRow
              ? (alias(ref + ' due date', taskRow.dueDate, taskRow.duedate, taskRow.due_date) ?? null)
              : null,
          },
          ref,
        ),
      )
    }
  }
  if (targets.size) throw new Error('Map contains assignments without matching exports.')
  if (!issues.length) throw new Error('No issues to review.')
  return issues
}

async function load(path: string) {
  if (!/\.json$/i.test(path) || !(await stat(path)).isFile())
    throw new Error('Expected a local JSON file.')
  const bytes = await readFile(path)
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
  } catch {
    throw new Error('Invalid JSON. Use UTF-8 and one array per table.')
  }
}
async function save(path: string, suffix: string, contents: string) {
  if (!path.toLowerCase().endsWith(suffix)) throw new Error('Output must end in ' + suffix + '.')
  await writeFile(path, contents, { flag: 'wx', mode: 0o600 })
}

async function main() {
  const { values: v } = parseArgs({
    options: {
      bugs: { type: 'string' },
      tasks: { type: 'string' },
      map: { type: 'string' },
      review: { type: 'string' },
      help: { type: 'boolean' },
    },
  })
  if (v.help || process.argv.length === 2) {
    console.log(help)
    return
  }
  if (!v.bugs && !v.tasks) throw new Error('Provide --bugs or --tasks. Use --help for examples.')
  const data = prepareLegacy(
    {
      bug_reports: v.bugs ? await load(v.bugs) : undefined,
      tasks: v.tasks ? await load(v.tasks) : undefined,
    },
    v.map ? await load(v.map) : [],
  )
  if (v.review) await save(v.review, '.json', JSON.stringify(data, null, 2) + '\n')
  console.log(v.review ? 'Review JSON written.' : 'Dry run. No files written.')
  console.log('Unmapped', data.filter((row) => !row.game).length)
  for (const kind of kinds) console.log(kind, data.filter((row) => row.kind === kind).length)
  console.log('Inspect free text for private content. No database operations performed.')
}

if (require.main === module)
  void main().catch((error) => {
    console.error(
      error instanceof Error && !('code' in error)
        ? error.message
        : 'Check arguments, file access and that outputs do not exist.',
    )
    process.exitCode = 1
  })
