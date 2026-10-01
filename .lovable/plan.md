# Bilingual notifications and Pomodoro refinements

## Build
- Add an English/Hindi notification language selector in Settings and persist it per account, with a local fallback.
- Provide matching English and Hindi copy for smart reminders and app events such as adding/completing tasks and starting/completing focus sessions.
- Keep notifications visible until the user clicks an OK action where browser support allows it; notification clicks will dismiss and return to GoalGrip.
- Make the Pomodoro completion tune repeat until the user presses a visible Stop alarm control.
- Change the Pomodoro analytics chart to a 15-hour scale, remove the white hover band, and give bars wider responsive sizing with balanced gaps.

## Data
- Add a `language` preference to `notification_settings`, defaulting existing accounts to English.
- Update Supabase types and the MySQL notification settings script.

## Validation
- Check the build, then verify Settings and Pomodoro on desktop and mobile-sized screens.

## Technical details
- Browser notification actions are supported through service-worker notifications. A persistent in-app alarm stop control will remain available even where notification action buttons are limited by the browser.
- Existing 15-second/two-hour scheduling, category switches, and once-per-day reminder limits remain unchanged.
