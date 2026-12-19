# DirectionLess — MySQL Schema & Laravel API Guide

MySQL schema plus a complete REST API contract so a Laravel 11 backend (Sanctum auth) can replace Supabase without changing app behaviour. Written for Cursor AI: follow it section by section.

## 1. Files (`database/mysql/`)

```
install.sql                # master installer (dependency order)
users.sql                  # users (auth) + profiles
user_roles.sql             # user_roles (admin | user) + admin seed
todos.sql                  # tasks (daily todos)
goals.sql                  # goal (priority goals), goals (weight target, legacy), tips
journey_records.sql        # dated past/current/future goals and work history
pomodoro_sessions.sql      # focus + break sessions
notification_settings.sql  # reminder toggles + language
subscriptions.sql          # subscription_plans (INR/USD) + user_subscriptions
analytics.sql              # v_daily_productivity view + leaderboard query
```

Install: `mysql -u root -p directionless < database/mysql/install.sql`

## 2. Tables

| Table | Used by | Key columns |
|---|---|---|
| users | Sign in / sign up (email + password only, no OAuth) | id CHAR(36), email, password_hash, name |
| profiles | Settings name, leaderboard display name | user_id, email, name |
| user_roles | Admin panel access | user_id, role ENUM(admin,user) |
| tasks | Todo page, Pomodoro task picker, leaderboard | user_id, title, priority ENUM(high,medium,low), completed, date |
| goal | Legacy priority-goal rows retained for compatibility | user_id, title, priority, completed |
| goals | Legacy weight target — not used by UI, keep for data compatibility | user_id, title, weight_goal, completed |
| journey_records | Goals page: dated past/current/future goals and work journey | user_id, start/end year/month, category, title, description, status |
| tips | Separate Sticky Notes page | user_id, title, description, color, is_pinned |
| pomodoro_sessions | Pomodoro timeline + chart | user_id, task_id NULL, priority ENUM(high,medium,low,break), started_at, ended_at, duration_seconds, date |
| notification_settings | Settings > Notifications | user_id PK, enable_all, morning, todo, pomodoro, motivational, language ENUM(english,hindi) |
| subscription_plans | Pricing page, admin price editor | id (free-month, six-months, twelve-months, lifetime), name, duration, price_inr, price_usd, featured, free, sort_order |
| user_subscriptions | Pro check | user_id, plan_code, status, started_at, ends_at, provider, external_id |

`goal` and `goals` are different tables — do not merge them.

## 3. Laravel setup

```bash
composer create-project laravel/laravel directionless-api
php artisan install:api          # Sanctum
```
- Use UUID primary keys: `use HasUuids;` on every model, `$keyType = 'string'`, `$incrementing = false`.
- `users.password_hash` column: set `getAuthPassword()` to return `$this->password_hash`.
- CORS (`config/cors.php`): allow the Vercel/Hostinger frontend origin and `https://goalgrip.lovable.app`.
- Auth: Bearer token (`$user->createToken('web')->plainTextToken`); frontend sends `Authorization: Bearer <token>`.
- Every user-owned query MUST filter by `auth()->id()`; never trust `user_id` from the request body.
- Booleans returned as `true/false` (cast `completed`, `featured`, `free`, settings toggles to `boolean`).

## 4. Routes (`routes/api.php`)

```php
Route::post('/auth/register', [AuthController::class, 'register']);
Route::post('/auth/login',    [AuthController::class, 'login']);
Route::get('/pricing/plans',  [PricingController::class, 'index']);   // public

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me',      [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/profile',      [ProfileController::class, 'show']);
    Route::put('/profile',      [ProfileController::class, 'update']);
    Route::get('/me/plan',      [PlanController::class, 'show']);

    Route::get('/tasks',            [TaskController::class, 'index']);    // ?date=YYYY-MM-DD | ?from=&to=
    Route::post('/tasks',           [TaskController::class, 'store']);
    Route::post('/tasks/copy-next-day', [TaskController::class, 'copyNextDay']); // {from_date}
    Route::patch('/tasks/{task}',   [TaskController::class, 'update']);
    Route::delete('/tasks/{task}',  [TaskController::class, 'destroy']);

    Route::apiResource('journey-records', JourneyRecordController::class)->except('show');
    // Existing goal rows are legacy compatibility data; the current Goals UI uses journey-records.
    Route::apiResource('tips', TipController::class)->except('show');

    Route::get('/pomodoro/sessions',  [PomodoroController::class, 'index']); // ?date= | ?from=&to=
    Route::post('/pomodoro/sessions', [PomodoroController::class, 'store']);

    Route::get('/notification-settings', [NotificationSettingController::class, 'show']);
    Route::put('/notification-settings', [NotificationSettingController::class, 'update']);

    Route::get('/leaderboard', [LeaderboardController::class, 'index']); // ?period=today|week|month

    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('/today-tasks',         [AdminController::class, 'todayTasks']);
        Route::put('/pricing/plans/{id}',  [AdminController::class, 'updatePlan']);
    });
});
```

## 5. Endpoint contracts

**Auth**
- `POST /auth/register` `{name, email, password}` → creates `users`, `profiles`, `notification_settings` (defaults), `user_subscriptions` (free-month, ends_at = now + 30 days) → `{token, user:{id,email,name}}`
- `POST /auth/login` `{email, password}` → `{token, user}` · 422 on bad credentials
- `GET /auth/me` → `{id, email, name, is_admin}`

**Plan** — `GET /me/plan` → `{is_pro, is_admin, plan_code, ends_at}`
- `is_admin` = row in `user_roles` with role admin.
- `is_pro` = is_admin OR a `user_subscriptions` row with status active/trialing, plan_code ≠ free-month, ends_at NULL or > now.

**Tasks** — row shape `{id, title, priority, completed, date, created_at}`
- `POST /tasks` `{title, priority, date}`. Free (non-Pro) users: only `high` allowed, max 3 high tasks per date → 403 `{error:"pro_required"}`. Pro: limits per priority per day enforced by UI.
- `PATCH /tasks/{id}` `{title?, priority?, completed?}`
- `POST /tasks/copy-next-day` copies all tasks of `from_date` to `from_date + 1` with `completed=false`.

**Goals journey** — `journey_records` rows `{id, start_year, start_month, end_year, end_month, category, title, description, status}`. `description` stores point-wise notes separated by newlines. Scope every query to the authenticated user; support create, update and delete. The UI filters selected current month ranges and groups completed historical records by year.

**Sticky Notes** — `tips` rows `{id, title, description, color, is_pinned}`. Scope CRUD to the authenticated user; return pinned notes first.

**Pomodoro**
- `POST /pomodoro/sessions` `{task_id?, priority, started_at, ended_at, duration_seconds}`.
  - Reject (422) if `duration_seconds < 300` — 5-minute rule applies to partial saves on Reset / Skip / leaving page.
  - Reject if `ended_at <= started_at` or duration > 86400.
  - Server sets `date` = date of `started_at`.
- `GET /pomodoro/sessions?from=&to=` → array of session rows. Free users: API may restrict range to last 7 days.

**Notification settings** — `GET` returns defaults if no row; `PUT` upserts `{enable_all, morning, todo, pomodoro, motivational, language}`.

**Leaderboard** — `GET /leaderboard?period=today|week|month` → `{entries:[{display_name, completed_count}]}`
- today: date = today; week: last 7 days; month: last 30 days. Count `tasks.completed = 1`.
- Sort `completed_count DESC, display_name ASC`. Name fallback `DirectionLess member`. Never return emails or user ids.

**Pricing** — `GET /pricing/plans` → plans ordered by `sort_order`. Frontend picks INR (India) or USD.

**Admin** (`EnsureUserIsAdmin` middleware: checks `user_roles`, 403 otherwise; never check by email in code)
- `GET /admin/today-tasks` → `{tasks:[{id, user_id, display_name, title, priority, completed}]}`
- `PUT /admin/pricing/plans/{id}` `{name?, duration?, price_inr?, price_usd?, featured?}`

## 6. Payments (later phase)
- Google Play Billing (TWA): verify purchase token server-side with Google Play Developer API, then insert `user_subscriptions` with `provider='play_billing'`, `external_id=purchaseToken`.
- Web checkout: same table with `provider='web'`. Lifetime → `ends_at NULL`.

## 7. Errors
JSON only: `{error: "message"}` with 401 (no token), 403 (not allowed / pro_required), 404, 422 (validation, `errors` object).
