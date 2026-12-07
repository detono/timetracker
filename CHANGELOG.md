# Changelog

All notable changes to TimeTracker are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Database migrations run automatically when the API starts, unless a release says otherwise.

After an update, everyone sees the notes of the releases they haven't seen yet in the app's
*What's new* window. Write them for the people using the app; put what only matters to people
who host or build on it (API changes, settings) under `### For developers`, which the window
leaves out.

## [Unreleased]

## [1.6.0] - 2026-12-07

### Added

- **When the break starts** (*Work schedule*): a new, optional column. Filled in, a half day of
  leave runs up to or from the break: with 8:30-12:15 and 13:00-17:30, a morning off is
  8:30-12:15 and an afternoon 13:00-17:30, instead of both being half the day's hours. A few
  hours of leave that cover the break no longer count it. Left empty, nothing changes.

### Changed

- The planboard under *All employees* / *Team overview* also shows people who haven't logged
  anything that week, as long as the week isn't over and their hours are compared with a
  schedule. Days from today on without hours show the scheduled hours, so you can see who is
  expected; on your own planboard too.

### For developers

- `WorkScheduleDay` in the work-schedule API has an optional `breakStartTime` (`HH:mm`, or null).
  It must lie inside the working day, with the break ending before the day ends.

## [1.5.0] - 2026-11-29

### Added

- **Clients** (*Projects* → *Clients*): a project now picks its client from a list instead of a
  typed name, so the same client can't end up spelled four ways. Typing a new name on a project
  adds it. A client can have an accounting code, and the list shows its projects and hours this
  month. Existing client names were moved over, with spelling variants like "Acme" and
  "acme " merged into one.
- **Activities** (*Projects* → *Activities*): what kind of work hours were, like Sales, Support
  or a permit, picked when logging hours. The hour type says work or leave; the activity says
  what the work was. Nobody sees the field until the company has activities.
- **Copy an entry**: *⋯* → *Copy* on an entry opens a new one with the same times, project,
  activity and notes, for today unless you pick another date. It works on entries in a closed
  month too, since the copy is a new entry.
- **More charts in Reports**: rings with the hours per activity and per client, the hours per
  project (the 8 biggest, the rest together), the hours per activity or client over time, a
  map of each client split into its projects, and, with more than one person, who works on
  which activity. A chart only shows when there's something to split by.
- *Reports* → *Tables* can show the hours per client or per activity instead of per project,
  with a CSV download for each.
- **Lock day** (*Company* → *General*): until which day of the next month people can complete a
  month. The mobile app reminds people who still miss days, two days before and on the day. It
  only reminds: locking the month stays up to you.

### Changed

- **Logging hours starts in the day's first free gap.** With 9:00–10:00 already logged, the
  form proposes 10:00 until the end of your working day instead of the whole day again. The
  break is only proposed once a day, and only when there's at least an hour of work besides it.
- **The hours per project, client and activity leave out leave.** A day off isn't time spent
  on a project, so holidays no longer show up as hours without a project. This changes those
  totals, their CSV downloads and the billable share compared with earlier versions. The hours
  report and worked vs. expected still count leave as before.

### For developers

- `GET /api/notifications`: what others did in the last 7 days that concerns the caller (leave
  requested, approved, rejected, cancelled), as far as it still holds. The mobile app looks there
  about every hour, so there's no push service to set up.
- `GET /api/locked-months/next`: the month that locks next by the company's lock day, and the
  caller's missing days. `monthLockDay` in `/api/company` (on `PUT`: 0 for none, left out:
  unchanged).
- New: `GET/POST /api/clients`, `PUT /api/clients/{id}`, `PATCH /api/clients/{id}/status`
  (employers), and the same under `/api/activities` (everyone can list, employers manage).
- Projects take and return `clientId`. `clientName` still works for older apps: on create and
  update it picks the client with that name, or adds it; `clientId` wins when both are sent.
- Time entries take and return `activityId`, and return `activityName`.
- New reports: `GET /api/reports/clients` and `/api/reports/activities` (each with `/csv`), the
  same lines as `/api/reports/projects` per client or activity, and
  `GET /api/reports/breakdown?by=client|activity&across=period|person&grouping=day|week|month`,
  the hours per client or activity per period or per person.
- `/api/reports/projects` and its CSV no longer count entries with a leave hour type.
- *Download all entries (CSV)* gets two columns at the end: `Activity` and `Client`. The
  existing columns keep their position.
- Migrations `AddClients` (moves the existing client names into the new table),
  `AddActivities`, `AddUserNotifications` and `AddMonthLockDay`. `apiVersion` stays at 1:
  everything is added, nothing removed.

## [1.4.2] - 2026-11-17
  
### Added

- **Charts in Reports.** *Reports* opens on a new *Charts* tab, already filled in for this
  month: hours logged against the schedule, the balance, the billable share and leave, a bar per
  week (or day, or month) with the schedule as a line, hours per project, a ring of hours per
  hour type, and for employers and supervisors everyone's balance and leave side by side.
  Employees see their own leave as a ring. The tables are under *Tables*, with the same filters.

### Fixed

- The planboard no longer shows weekend days that nobody worked or is scheduled on.
- A sign-in that expired since your last visit now goes to the login page, so the *Approve* and
  *Reject* buttons in leave emails open the request after signing in.

## [1.4.1] - 2026-11-16

### Added

- **Support sign-in**: a platform admin can sign in as one of a company's employers
  (*Companies* → *⋯* → *Sign in as employer*) to set things up for them, like webhooks or email.
  It lasts 30 minutes, a banner shows it with a way back, and it can't change the employer's
  password or language. The company's activity log shows the sign-in and every change made
  during it, under the admin's name.

### Changed

- **A clearer planboard.** Each day shows its total and a small time line with a piece per
  entry, so breaks and days split over several tasks stand out. For people whose hours are
  compared with a work schedule, the line shows the scheduled hours, hatches work outside them,
  and the day says how far it is from the schedule; next to each name is the week so far
  against the schedule. Days in a row of the same leave become one bar, today is outlined,
  quiet weekends take less room, and a legend explains the colors. Clicking a day with several
  entries lists them first, so you can pick the one to edit.
- The activity log now also records hours that someone else logged *for* an employer while
  signed in as them.

### For developers

- `POST /api/tenants/{id}/employers/{userId}/sign-in` (platform admin only) returns a sign-in
  as that employer, without a refresh token. Its token carries `impersonator_id` and
  `impersonator_name` claims; `PUT /api/auth/language` and `POST /api/auth/change-password`
  answer `403` with code `notDuringSupportSignIn` for it. It stops working as soon as the admin
  is deactivated.
- New activity log action: `SupportSignIn`.

## [1.4.0] - 2026-11-10

### Added

- **Webhooks** (*Company* → *Webhooks*): when leave is requested, approved, rejected or
  cancelled, the app calls the addresses you choose, so another system (payroll, n8n, Zapier…)
  can follow along. Each call is signed, failed calls are retried for about 8 hours, and the tab
  shows recent calls with a *Send test* and *Send again*. See *Webhooks* in the README.
- **External ID** for employees (*⋯* → *External ID*) and hour types: the ID another system
  knows them by, sent along in webhook calls.
- Leave request emails have **Approve** and **Reject** buttons in the app's colours. They open
  the request in the app (after signing in) and ask to confirm. They need the new `APP_URL`
  setting, the address people open the app at; without it the email looks as before.
- The planboard shows public holidays and company days off: the name under the date, and the
  day shaded.
- After an update, a **What's new** window shows once what changed since you last looked.
- **Leave for a few hours**, e.g. for the dentist: choose *A few hours* as the part of the day
  and give a start and end time within your working day. Approving it books just those hours.
  Several short leaves can share a day, as long as their times don't overlap.
- A supervisor doesn't have to approve leave: untick **Also approves leave** under their name
  on the *Employees* page. They still see the person's hours, but leave requests go to the
  employers.
- **Company → Employers also get leave requests that a supervisor handles**: employers get
  their own copy of those requests, in their own language, and can approve or reject them
  too.

### Changed

- Emails have a new look in the app's colours, with the request's details at a glance.
- After signing in you land on the page you were trying to open, e.g. from a link in an email,
  instead of always on *My hours*.

### Fixed

- Emails said "TimeTracker" even when `APP_TITLE` gives the app another name.
- Choosing a supervisor on the *Employees* page failed with an "unsupported format" error.

### For developers

- Users and hour types in the API have an `externalId`, set with
  `PUT /api/users/{id}/external-id` and in the hour type body.
- New settings: `APP_URL` (for the email buttons) and `WEBHOOK_ALLOW_INTERNAL_HOSTS` (webhooks
  only call public addresses unless it's `true`).
- `GET /api/whats-new` gives the signed-in user the release notes they haven't seen, and
  `POST /api/whats-new/seen` remembers they did. The notes come from this file, built into the
  API image; `### For developers` sections are left out.
- Leave requests have a new day part, `Hours`, with `startTime` and `endTime` (`"14:00"`). They
  are in the request body, the `preview` query, the leave request answers and webhook calls;
  for other day parts they're `null`.
- `POST /api/users/{id}/supervisor` takes `?approvesLeave=true|false`; users have
  `supervisorApprovesLeave`. The company has `copyEmployersOnLeaveRequests`; leaving it out of
  `PUT /api/company` keeps it.

## [1.3.2] - 2026-11-08

### Added

- **Projects** can have a budget in hours, shown as how much of it is used, and be marked
  billable. They can be limited to certain people: only they see the project when logging hours,
  and the API refuses it for anyone else.
- A project's hours per person can be shown for a date range instead of only over all time.
- *Reports* can be limited to one project, and show the hours per project in the dates with how
  many are billable, also as a CSV file.

### For developers

- New: `GET /api/projects/{id}/breakdown?from=&to=`, `GET /api/reports/projects` and
  `/api/reports/projects/csv`. The hours report and the entries CSV take an optional `projectId`.
- `GET /api/projects` only gives employees the projects they may log hours on. Each project now
  also has `budgetHours`, `isBillable`, `memberIds` (filled in for employers) and `canLog`.

## [1.3.1] - 2026-11-08

### Changed

- Questions like *Lock this month?*, *Deactivate this person?* or *Delete this entry?* open in
  the app's own dialog instead of the browser's popup, with a short explanation of what happens.
  Rejecting or revoking leave asks for the optional reason in the same dialog.

## [1.3.0] - 2026-11-06

### Added

- The version (e.g. `v1.3.0`) shows in small print under the menu and on the sign-in page.

### For developers

- The mobile app stays signed in: when it signs in with `issueRefreshToken`, it gets a refresh
  token it swaps at `POST /api/auth/refresh` for a new sign-in, and revokes at
  `POST /api/auth/logout`. It works for `JWT_REFRESH_TOKEN_DAYS` (default 14) without being
  used, works once, and a copied token that gets used twice ends that sign-in. Changing or
  resetting a password, or deactivating someone or their company, ends it too. The website
  doesn't use refresh tokens.
- `GET /api/info` also gives the installation's name and colours (the same `APP_TITLE` and
  `COLOR_*` settings as the website), so the mobile app can look the part before anyone signs in.

## [1.2.0] - 2026-11-05

### Added

- *Reports* has *Download all entries (CSV)*: every entry in the dates, one row each, with
  start and end time, break, hour type, project, location, notes, and when it was recorded
  and last changed.

### For developers

- `GET /api/info` tells apps, without signing in, that this is a TimeTracker server and which
  API version it speaks.
- The README says who's responsible for the personal data in an installation.

## [1.1] - 2026-10-29

### Changed

- **New look**: the menu moved to a sidebar with icons, with the employer pages grouped under
  *Manage* and your name and sign-out at the bottom. On laptops and phones it slides in from
  the menu button.
- *My hours* shows a progress bar under the week, month and year, and how much leave you have
  left.
- Table rows with several actions (employees, hour types, projects, companies, hours) have one
  "⋯" menu instead of a row of buttons.
- On phones, your hours, leave and the employee list show as cards instead of wide tables.
- The *Company* page is split into tabs: General, Working hours, Public holidays, Email and
  Activity. `/email` opens the Email tab.

### Fixed

- Logging hours proposed 9:00 to 17:00 every day; it now proposes your scheduled hours and break
  for the chosen day.
- Just after midnight, logging hours proposed yesterday's date.

## [1.0.0] - 2026-10-29

### Added

- **Outgoing email per company**, via SMTP or Microsoft 365 (Graph), with a test email.
  Secrets are encrypted and never returned by the API.
- **Leave**: requests with approval by the supervisor or any employer, yearly leave
  balances in hours, and half days. Approving books the leave as time entries. Approvers
  get a badge, a dashboard banner and an email.
- **Work schedules**: a company schedule per weekday, with personal schedules for e.g.
  part-timers.
- **Worked vs. expected**: *My hours* shows the week, month and year so far against the
  schedule. Employers and supervisors see the same for their team.
- **Company page**: name, address, work schedule, public holidays and email settings in
  one place.
- **Public holidays**: load the official holidays for the company's country (and region)
  from Nager.Date, or add and remove days by hand.
- **Tracks hours** setting per person, to leave e.g. an owner out of the overview.
- **Language per user**, picked on *My account* and also used for their emails. Adding a
  language is a matter of adding a file (see the README).
- Dark mode that follows the operating system.
- README section listing every external service the app contacts.
- **Forgot password**: people reset their own password with a code emailed by their
  company, when it has email set up.
- **Platform admins can reset an employer's password**, for when a company is locked out.
- **Closed months**: employers lock a month once its hours are final. Nobody can change
  hours or leave in it until it's unlocked (*Reports → Closed months*).
- **Protection against password guessing**: 5 wrong passwords lock an address for 15 minutes,
  and sign-in and reset requests are limited per IP address. No extra dependencies.
- **Worked vs. expected in reports**: per person per period on the Reports page, with its own
  CSV export.
- **Activity log** on the Company page: who locked months, changed someone else's hours,
  reset passwords or (de)activated accounts.

### Security

- The API refuses to start with a missing, short or example JWT signing secret.
- Every request checks that the token's role and company match the account, so a token
  signed with a leaked secret still can't claim more rights.
- The bootstrap platform admin can't use the example password, and chooses a new password at
  the first sign-in.
- Company SMTP settings can't point at internal addresses (`localhost`, private networks,
  cloud metadata), unless `EMAIL_ALLOW_INTERNAL_HOSTS=true`. **Check this when upgrading** if
  your mail server is on your own network.
- Security headers (Content Security Policy, no framing, no sniffing) on everything the
  frontend serves, and nginx no longer shows its version.
- Endpoints require sign-in unless they explicitly allow anonymous access.
- Signing in with an unknown address takes as long as with a known one.
- Updated frontend packages with known vulnerabilities (vite, vitest, follow-redirects,
  source-map-js, brace-expansion); builds install exactly the locked versions (`npm ci`).

### Changed

- The *Email* menu item moved into the *Company* page (`/email` redirects there).
- Employers no longer request leave; they log time off as hours.
- Dates follow the chosen language.
- Passwords set by someone else (new accounts and resets) are temporary: the person must
  choose their own at their next login.
- Hour types look the same everywhere: a pill with a dot in the hour type's color.
- The menu folds behind a menu button on laptops and phones, and every page fits a phone
  screen; wide tables scroll inside their own box.
- Tables keep their rows and buttons aligned, and fields, dropdowns and checkboxes look the
  same everywhere, also in dark mode.
- Manage employees shows the email under the name, and Leave shows the comment under the
  period, so both tables fit on a laptop.
- The browser tab shows a clock icon in the brand color.
- Changing your password signs you out on your other devices. `POST /api/auth/change-password`
  now returns a new sign-in instead of an empty response.

### Fixed

- Running a report with any hours in it showed a blank page (since 0.3.0).
- Making an hour type the default while another one was the default failed with a server error.
- Hour type names that differ only in capitals (e.g. "work" and "Work") are now caught as
  duplicates.
- Texts that were always English (hour type form, project details, list/planboard toggle)
  are now translated, and English texts use sentence case throughout.
- CSV exports quote names with commas, quotes or line breaks correctly, and names can't run as
  spreadsheet formulas.
- Deactivating a person or company, or resetting their password, now signs them out right
  away instead of when their sign-in expires (up to 8 hours later).
- Docker health checks: containers no longer show as unhealthy.
- Editing an hour type no longer saves the create form's color.

## [0.5.0] - 2026-10-27

### Added

- **Multiple companies per installation.** Each company has its own people, hour types,
  projects and hours, and can't see another company's data.
- **Platform admins**, who create, deactivate and reactivate companies but can't see their
  data.

### Changed

- **Breaking:** existing databases aren't migrated and must be recreated
  (`docker compose down -v`). Rename `SEED_EMPLOYER_*` to `SEED_ADMIN_*` in `.env`; the
  bootstrap account is now a platform admin.

## [0.4.0] - 2026-10-27

### Added

- Optional location on time entries, with a *Use my location* button.
- Docker images are built and published for every version tag.

### Fixed

- Hour type names are checked for duplicates in every language, not only English.

## [0.3.0] - 2026-09-13

### Added

- Projects.
- Hour type names in several languages.

## [0.2.1] - 2026-09-11

### Added

- English, Dutch and French.
- The header uses the primary brand color.

## [0.2] - 2026-09-11

### Added

- Docker images on Docker Hub.

## [0.1] - 2026-09-11

### Added

- First release: logging hours, list and planboard views, reports per day, week and month,
  and the Employee, Supervisor and Employer roles.

[Unreleased]: https://github.com/detono/timetracker/compare/v1.6.0...HEAD
[1.6.0]: https://github.com/detono/timetracker/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/detono/timetracker/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/detono/timetracker/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/detono/timetracker/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/detono/timetracker/compare/v1.3.2...v1.4.0
[1.3.2]: https://github.com/detono/timetracker/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/detono/timetracker/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/detono/timetracker/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/detono/timetracker/compare/v1.1...v1.2.0
[1.1]: https://github.com/detono/timetracker/compare/v1.0.0...v1.1
[1.0.0]: https://github.com/detono/timetracker/compare/v0.5.0...v1.0.0
[0.5.0]: https://github.com/detono/timetracker/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/detono/timetracker/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/detono/timetracker/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/detono/timetracker/compare/v0.2...v0.2.1
[0.2]: https://github.com/detono/timetracker/compare/v0.1...v0.2
[0.1]: https://github.com/detono/timetracker/releases/tag/v0.1
