# Architecture rules

- Store notification language in `notification_settings` and mirror it in user-scoped local storage so event messages stay account-specific and work during temporary network failures.