export type UserRole = "Employee" | "Employer" | "PlatformAdmin";

export interface AuthResult {
  token: string;
  userId: string;
  fullName: string;
  role: UserRole;
  /** The user's company; null for platform admins. */
  tenantName: string | null;
  /** The language the user picked; null if they haven't yet. */
  language: string | null;
  /** True when someone else set the password; the user must choose their own first. */
  mustChangePassword: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  isActive: boolean;
  userCount: number;
  createdAtUtc: string;
}

/** An employer of a company, as a platform admin sees it. */
export interface TenantEmployer {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
}

export interface UserAccount {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  supervisorId: string | null;
  /** Whether the supervisor also approves their leave; when not, employers do. Defaults to true. */
  supervisorApprovesLeave?: boolean;
  isActive: boolean;
  /** Whether their logged hours are compared with their work schedule. */
  tracksHours: boolean;
  /** Their id in another system, like payroll; sent along in webhooks. */
  externalId?: string | null;
}

export interface HourType {
  id: string;
  localizedNames: Record<string, string>;
  colorHex: string;
  isActive: boolean;
  isDefault: boolean;
  /** Can be requested as leave. */
  isLeave: boolean;
  /** Uses up the yearly leave balance. */
  deductsFromLeaveBalance: boolean;
  /** Its code in another system, like payroll; sent along in webhooks. */
  externalId?: string | null;
}

export interface TimeEntry {
  id: string;
  userId: string;
  userFullName: string;
  hourTypeId: string;
  projectId: string | null;
  localizedHourTypeNames: Record<string, string>;
  hourTypeColor: string;
  workDate: string; // yyyy-MM-dd
  startTime: string; // HH:mm:ss
  endTime: string;
  breakMinutes: number;
  durationHours: number;
  notes: string | null;
  projectName: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  /** What kind of work it was, if the company uses activities. */
  activityId: string | null;
  activityName: string | null;
}

/** What kind of work an entry was, such as "Sales" or "Permit". */
export interface Activity {
  id: string;
  name: string;
  isActive: boolean;
}

/** Who projects are done for. */
export interface Client {
  id: string;
  name: string;
  /** The client's code in another system, like accounting. */
  externalId: string | null;
  isActive: boolean;
  /** Projects done for this client, archived ones included. */
  projectCount: number;
  totalHoursThisMonth: number;
}

export interface ClientInput {
  name: string;
  externalId: string | null;
}

export interface Project {
  id: string;
  name: string;
  clientId: string | null;
  clientName: string | null;
  isActive: boolean;
  totalHoursLifetime: number;
  totalHoursThisMonth: number;
  /** How many hours the project may take in total, if it has a budget. */
  budgetHours: number | null;
  isBillable: boolean;
  /** Who may log hours on it; empty means everyone. Only filled in for employers. */
  memberIds: string[];
  /** Whether you may log your own hours on it. */
  canLog: boolean;
}

export interface ProjectInput {
  name: string;
  /** An existing client. Wins over clientName. */
  clientId: string | null;
  /** A client that doesn't exist yet; the API adds it, or reuses one with this name. */
  clientName: string | null;
  budgetHours: number | null;
  isBillable: boolean;
  memberIds: string[];
}

/** Hours on one project in a report; projectId is null for hours without a project. */
export interface ProjectHoursLine {
  projectId: string | null;
  projectName: string | null;
  clientName: string | null;
  isBillable: boolean;
  totalHours: number;
  entryCount: number;
}
/** What the hours on the reports are split by. */
export type HoursPer = "project" | "client" | "activity";

/** Hours of one client or activity in a report; id and name are null for the hours without one. */
export interface GroupedHoursLine {
  id: string | null;
  name: string | null;
  /** How many projects these hours were logged on. */
  projectCount: number;
  /** The part of the hours logged on billable projects. */
  billableHours: number;
  totalHours: number;
  entryCount: number;
}

/**
 * The hours of one client or activity in one period or for one person (the reports'
 * breakdown); id and name are null for the hours without one.
 */
export interface HoursBreakdownCell {
  id: string | null;
  name: string | null;
  /** The period's first day (yyyy-MM-dd), or the person's id. */
  columnKey: string;
  /** The period's label (2026-W45), or the person's name. */
  columnLabel: string;
  totalHours: number;
}

/** Everything the charts split the hours worked by (leave isn't counted in any of it). */
export interface ReportSplits {
  projectLines: ProjectHoursLine[];
  clientLines: GroupedHoursLine[];
  activityLines: GroupedHoursLine[];
  /** Per period, in the report's grouping. */
  activityPeriods: HoursBreakdownCell[];
  clientPeriods: HoursBreakdownCell[];
  /** Per person: who works on what. */
  activityPeople: HoursBreakdownCell[];
}

/** How the hours per project, client or activity show: what they're split by and how to change that. */
export interface HoursPerView {
  by: HoursPer;
  /** The splits that make sense for this company. */
  options: HoursPer[];
  onChange: (by: HoursPer) => void;
  projectLines: ProjectHoursLine[];
  /** The hours per client or activity; empty when split per project. */
  groupedLines: GroupedHoursLine[];
  /** Whether there's anything to split: hours on a project or on an activity. */
  available: boolean;
}

export interface ProjectBreakdown {
  userId: string;
  employeeName: string;
  totalHours: number;
}

export type ReportGrouping = "Day" | "Week" | "Month";

export interface HoursReportLine {
  userId: string;
  userFullName: string;
  hourTypeId: string;
  /** Already in the signed-in user's language. */
  hourTypeName: string;
  hourTypeColor: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  entryCount: number;
}

/** Worked vs. expected for one person in one period; the period is cut to the requested dates. */
export interface HoursBalanceLine {
  userId: string;
  userFullName: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  workedHours: number;
  expectedHours: number;
  /** Worked minus expected: negative means behind. */
  differenceHours: number;
}

export interface HoursReport {
  grouping: ReportGrouping;
  from: string;
  to: string;
  lines: HoursReportLine[];
  grandTotalHours: number;
}

export type MailProvider = "Smtp" | "MicrosoftGraph";
export type SmtpSecurity = "StartTls" | "SslOnConnect" | "None";

/** A company's mail settings as the API returns them: secrets are never included, only whether one is set. */
export interface MailSettings {
  isConfigured: boolean;
  isEnabled: boolean;
  provider: MailProvider;
  fromAddress: string;
  fromName: string | null;
  smtpHost: string | null;
  smtpPort: number;
  smtpSecurity: SmtpSecurity;
  smtpUsername: string | null;
  hasSmtpPassword: boolean;
  graphTenantId: string | null;
  graphClientId: string | null;
  graphMailbox: string | null;
  hasGraphClientSecret: boolean;
}

/** Body for saving mail settings. An empty or null secret keeps the stored one. */
export interface UpdateMailSettingsPayload {
  provider: MailProvider;
  isEnabled: boolean;
  fromAddress: string;
  fromName: string | null;
  smtpHost: string | null;
  smtpPort: number;
  smtpSecurity: SmtpSecurity;
  smtpUsername: string | null;
  smtpPassword: string | null;
  graphTenantId: string | null;
  graphClientId: string | null;
  graphClientSecret: string | null;
  graphMailbox: string | null;
}

export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";

export interface WorkScheduleDay {
  dayOfWeek: Weekday;
  startTime: string; // HH:mm[:ss]
  endTime: string;
  breakMinutes: number;
  /** When the break starts (HH:mm[:ss]), if known: half-day leave then splits at the break. */
  breakStartTime?: string | null;
}

/** Where someone's hours come from: their own schedule, the company's, or the built-in Monday-Friday 9-17. */
export type WorkScheduleSource = "Personal" | "Company" | "BuiltIn";

export interface WorkSchedule {
  /** Null for the company schedule. */
  userId: string | null;
  source: WorkScheduleSource;
  days: WorkScheduleDay[];
  weeklyHours: number;
}

export type LeaveRequestStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";

/**
 * Which part of a day leave covers. "Hours" is a few hours of a single day, from startTime to endTime.
 * Over several days, only the first day can be "Afternoon" and the last "Morning".
 */
export type DayPart = "Full" | "Morning" | "Afternoon" | "Hours";

export interface LeaveRequest {
  id: string;
  userId: string;
  userFullName: string;
  hourTypeId: string;
  localizedHourTypeNames: Record<string, string>;
  hourTypeColor: string;
  startDate: string; // yyyy-MM-dd
  endDate: string;
  firstDayPart: DayPart;
  lastDayPart: DayPart;
  /** For leave of a few hours ("Hours"): "HH:mm:ss". Null otherwise. */
  startTime?: string | null;
  endTime?: string | null;
  hours: number;
  comment: string | null;
  status: LeaveRequestStatus;
  reviewedByName: string | null;
  reviewedAtUtc: string | null;
  reviewComment: string | null;
  createdAtUtc: string;
  canReview: boolean;
  canCancel: boolean;
  /** For pending requests that use up the balance: what the requester has left before it's booked. */
  remainingBalanceHours: number | null;
  exceedsBalance: boolean;
  /** Some days are in a locked month: it can't be approved or revoked until it's unlocked. */
  inLockedMonth: boolean;
}

export interface LeavePreview {
  /** A half day counts as 0.5. */
  workingDays: number;
  hours: number;
  deductsFromBalance: boolean;
  remainingBalanceHours: number | null;
  exceedsBalance: boolean;
  overlapsExistingRequest: boolean;
}

export interface LeaveBalance {
  userId: string;
  userFullName: string;
  year: number;
  /** Null when no allowance was set for this year. */
  allowanceHours: number | null;
  usedHours: number;
  pendingHours: number;
  remainingHours: number | null;
}

/** Logged versus scheduled hours over a period ending today. Positive difference = more than scheduled. */
export interface HoursPeriod {
  from: string;
  to: string;
  workedHours: number;
  expectedHours: number;
  differenceHours: number;
}

export interface HoursDay {
  date: string;
  workedHours: number;
  expectedHours: number;
  /** Not counted in the totals yet: a day still to come, or today while nothing is logged for it. */
  isPending: boolean;
  hasLeave: boolean;
  /** The public holiday or company day off on this day, if any. */
  holidayName: string | null;
}

export interface MyHoursOverview {
  asOf: string;
  /** False for people whose hours aren't compared with a schedule; the overview is then hidden. */
  tracksHours: boolean;
  scheduleSource: WorkScheduleSource;
  weeklyScheduleHours: number;
  week: HoursPeriod;
  month: HoursPeriod;
  year: HoursPeriod;
  days: HoursDay[];
}

export interface TeamMemberHours {
  userId: string;
  fullName: string;
  scheduleSource: WorkScheduleSource;
  weeklyScheduleHours: number;
  week: HoursPeriod;
  month: HoursPeriod;
  year: HoursPeriod;
}

export interface Company {
  name: string;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  /** ISO 3166-1 alpha-2, e.g. "BE". Decides which public holidays apply. */
  countryCode: string | null;
  /** ISO 3166-2, e.g. "DE-BY", for countries where holidays differ per region. */
  region: string | null;
  /** Employers also get an email about leave requests a supervisor handles. */
  copyEmployersOnLeaveRequests?: boolean;
  /** Until which day (1-28) of the next month people can complete a month; null for none. Saving takes 0 for none. */
  monthLockDay?: number | null;
}

export interface PublicHoliday {
  id: string;
  date: string; // yyyy-MM-dd
  name: string;
}

export interface PublicHolidayImport {
  added: number;
  holidays: PublicHoliday[];
}

/** A month whose hours are final; nobody can change them until an employer unlocks it. */
export interface LockedMonth {
  year: number;
  /** 1–12. */
  month: number;
  lockedByName: string;
  lockedAtUtc: string;
}

/** One line of the company's activity log. */
export interface AuditEntry {
  id: string;
  atUtc: string;
  actorName: string;
  actorRole: "Employer" | "Employee" | "PlatformAdmin";
  /** E.g. "MonthUnlocked" or "TimeEntryUpdated". */
  action: string;
  subjectName: string | null;
  /** Per action, e.g. "month", "entry", or "before" and "after". */
  details: Record<string, string>;
}

export interface Webhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  isEnabled: boolean;
  /** An extra header sent with every call, e.g. "Authorization". Its value is never sent back. */
  headerName: string | null;
  hasHeaderValue: boolean;
  createdAtUtc: string;
}

export type WebhookDeliveryStatus = "Pending" | "Succeeded" | "Failed";

export interface WebhookDelivery {
  id: string;
  webhookId: string;
  webhookName: string;
  eventType: string;
  /** Who and when it's about, e.g. "Eva Peeters · 2026-11-16 – 2026-11-20". */
  summary: string;
  status: WebhookDeliveryStatus;
  attempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  createdAtUtc: string;
  lastAttemptAtUtc: string | null;
  nextAttemptAtUtc: string | null;
}

export interface WebhooksOverview {
  availableEvents: string[];
  webhooks: Webhook[];
  recentDeliveries: WebhookDelivery[];
}

/** One section ("Added", "Changed", "Fixed"…) of a release's notes. Items are short Markdown. */
export interface ReleaseSection {
  title: string;
  items: string[];
}

export interface Release {
  version: string;
  date: string; // yyyy-MM-dd
  sections: ReleaseSection[];
}

export interface WhatsNew {
  /** Releases the user hasn't seen yet, newest first. */
  releases: Release[];
}
