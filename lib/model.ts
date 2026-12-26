export const games = [
  { id: '10778548401', name: 'Build a Snow House', cover: '/games/snow-house.webp' },
  { id: '10773445147', name: 'Dont Splash For Animal Eggs', cover: '/games/splash-1.webp' },
  { id: '10772028115', name: 'Shovel A Driveway', cover: '/games/driveway.webp' },
  { id: '10768602130', name: 'Steal Hero Egg', cover: '/games/hero-egg.webp' },
] as const
export const statuses = ['Open', 'In progress', 'Ready for QA', 'Done'] as const
export const priorities = ['Critical', 'High', 'Medium', 'Low'] as const
export const kinds = ['Bug', 'Feedback', 'Task'] as const
export const platforms = ['Desktop', 'Mobile', 'Tablet', 'Console', 'VR', 'All'] as const
export type Priority = (typeof priorities)[number]
export type Stage = (typeof statuses)[number]
export type Kind = (typeof kinds)[number]
export type Platform = (typeof platforms)[number]
export type Role = 'Admin' | 'Developer' | 'Tester'
export type Person = { id: string; username: string; role: Role }
export type Tester = Person & {
  status: 'Invited' | 'Active' | 'Disabled' | 'Expired'
  lastSeen: string | null
  expires: string | null
}
export type ReportInput = {
  game: string
  kind: Kind
  title: string
  description: string
  priority: Priority
  platform: Platform
  steps: string
  expected: string
  actual: string
  build: string
  evidence?: string | string[]
}
export type Ticket = {
  id: number
  game: string
  title: string
  kind: Kind
  priority: Priority
  platform: Platform
  status: Stage
  reporter: Person
  assignee: Person | null
  updatedAt: string
  createdAt: string
  comments: number
  yes: number
  no: number
  round: number
  version: number
  dueDate: string | null
}
export type EventRow = {
  id: number
  at: string
  actor: Person
  action: 'comment' | 'change' | 'vote' | 'created'
  note: string
  image: boolean
  files?: Attachment[]
}
export type TicketDetail = Ticket &
  Omit<ReportInput, 'evidence'> & { activity: EventRow[]; vote: 'pass' | 'fail' | null }
export type Filters = {
  q?: string
  game?: string
  status?: Stage
  kind?: Kind
  priority?: Priority
  mine?: 'reported' | 'assigned'
  order?: 'recent' | 'oldest' | 'priority'
  page: number
}
export type TicketList = { items: Ticket[]; total: number; counts: Record<Stage, number> }
export const pageSize = 48
export type Viewer = Person & { expires: string; localDeadline?: number; owner?: boolean }
export type ArchivedIssue = {
  ref: string
  kind: Kind
  title: string
  description: string
  oldStatus: string
  priority: Priority
  platform: Platform
  reported: string | null
  dueDate: string | null
  ticket: number | null
  game: string | null
}
export type IssueInsights = {
  asOf: string
  total: number
  active: number
  unassigned: number
  overdue: number
  critical: number
  stages: Record<Stage, number>
  trend: { day: string; bugs: number; feedback: number; tasks: number }[]
  workload: { name: string; active: number; ready: number; overdue: number }[]
  attention: Ticket[]
}
export type IssueAction =
  | { action: 'list'; filters: Filters }
  | { action: 'create'; report: ReportInput }
  | { action: 'read'; id: number }
  | {
      action: 'change'
      id: number
      version: number
      status?: Stage
      priority?: Priority
      assignee?: string | null
      dueDate?: string | null
      note?: string
    }
  | { action: 'comment'; id: number; note: string; evidence?: string | string[] }
  | { action: 'vote'; id: number; round: number; verdict: 'pass' | 'fail'; note: string }
export type RequestAction =
  | IssueAction
  | { action: 'similar'; game: string; title: string }
  | { action: 'notices'; id?: number; all?: true }
  | { action: 'history'; tester?: string; game?: string; page: number }
  | ({ action: 'playtests'; game: string } & PlaytestAction)
  | { action: 'me' | 'logout' | 'team' | 'archive' }
  | { action: 'migrate'; ref: string; game: string; title: string; description: string }
  | { action: 'insights'; game?: string }
  | { action: 'login'; username: string; password: string }
  | { action: 'activate'; code: string; password: string }
  | { action: 'changePassword'; currentPassword: string; password: string }
  | { action: 'invite'; username: string }
  | { action: 'disable' | 'reissue'; id: string }
  | { action: 'chat'; game: string; before?: number }
  | { action: 'post'; game: string; note: string }
export type ChatMessage = { id: number; actor: Person; at: string; note: string }
export type Attachment = {
  slot: number
  bytes: number
  mime: 'image/webp' | 'video/mp4' | 'video/webm'
}
export type Notice = {
  id: number
  game: string
  issue: number | null
  message: number | null
  actor: string
  kind: 'mention' | 'assignment'
  title: string
  at: string
  read: boolean
}
export type IssueSummary = Pick<Ticket, 'id' | 'title' | 'status'>
export type QAHistory = {
  tester: string | null
  people: Person[]
  reported: number
  passed: number
  failed: number
  total: number
  entries: {
    event: number
    issue: number
    title: string
    game: string
    at: string
    action: 'report' | 'pass' | 'fail'
    note: string | null
  }[]
}
export type PlaytestAction =
  | { op: 'list' }
  | { op: 'link' | 'unlink'; release: string; ticket: number }
  | { op: 'schedule'; release: string; name: string; goal: string; startsAt: string; testers: string[] }
  | { op: 'close'; sessionId: string }
  | { op: 'result'; sessionId: string; verdict: 'pass' | 'fail'; note: string }
export type PlaytestData = {
  releases: {
    id: string
    version: string
    title: string
    publishedAt: string | null
    tickets: (IssueSummary & { priority: Priority })[]
  }[]
  sessions: {
    id: string
    release: string
    name: string
    goal: string
    startsAt: string
    closedAt: string | null
    testers: { id: string; username: string; verdict: 'pass' | 'fail' | null; note: string | null }[]
  }[]
  testers: { id: string; username: string }[]
}
export type Reply = {
  assignments?: { id: string; game: string; version: string; name: string; startsAt: string }[]
  notices?: Notice[]
  unread?: number
  history?: QAHistory
  playtests?: PlaytestData
  similar?: IssueSummary[]
  prior?: 'staff' | 'tester' | 'out' | 'tester-out'
  changed?: boolean
  archive?: ArchivedIssue[]
  insights?: IssueInsights
  viewer?: Viewer | null
  members?: Person[]
  testers?: Tester[]
  invite?: string
  messages?: ChatMessage[]
  list?: TicketList
  issue?: TicketDetail
  error?: string
}
export type Send = (input: RequestAction) => Promise<Reply>
