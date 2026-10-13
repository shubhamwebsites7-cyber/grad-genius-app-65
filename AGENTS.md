# Architecture rules

- Store notification language in `notification_settings` and mirror it in user-scoped local storage so event messages stay account-specific and work during temporary network failures.
- Keep pricing plans in a shared, tested catalog separate from page rendering so displayed prices remain consistent with future billing integration.
- Render public pricing through the shared app shell outside `ProtectedRoute`, so navigation stays consistent without requiring sign-in.