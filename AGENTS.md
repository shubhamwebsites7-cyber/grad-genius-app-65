# Architecture rules

- Store notification language in `notification_settings` and mirror it in user-scoped local storage so event messages stay account-specific and work during temporary network failures.
- Keep timeline hour-number preferences in an account-scoped browser-local 24-hour color map, separate from session-priority colors; this permits overlapping range edits without changing tracked data.