-- Aggregated productivity views / leaderboard queries

-- Daily productivity score (60% tasks completed / 10, 40% focus hours / 8)
CREATE OR REPLACE VIEW v_daily_productivity AS
SELECT
  u.id AS user_id,
  d.date AS date,
  COALESCE(t.completed_count, 0) AS tasks_completed,
  COALESCE(p.focus_hours, 0) AS focus_hours,
  ROUND(
    LEAST(1, COALESCE(t.completed_count,0)/10) * 60 +
    LEAST(1, COALESCE(p.focus_hours,0)/8) * 40
  ) AS productivity_score
FROM users u
JOIN (
  SELECT DISTINCT date FROM tasks
  UNION SELECT DISTINCT date FROM pomodoro_sessions
) d
LEFT JOIN (
  SELECT user_id, date, SUM(completed) AS completed_count
  FROM tasks GROUP BY user_id, date
) t ON t.user_id = u.id AND t.date = d.date
LEFT JOIN (
  SELECT user_id, date, SUM(duration_seconds)/3600 AS focus_hours
  FROM pomodoro_sessions WHERE priority <> 'break'
  GROUP BY user_id, date
) p ON p.user_id = u.id AND p.date = d.date;

-- Leaderboard: include every user with at least one completed task.
-- Replace ? with 'today', 'week', or 'month' in application code.
-- Today:    date >= CURRENT_DATE
-- Week:     date >= CURRENT_DATE - INTERVAL 6 DAY
-- Month:    date >= CURRENT_DATE - INTERVAL 29 DAY
SELECT
  u.id AS user_id,
  COALESCE(NULLIF(TRIM(u.name), ''), 'DirectionLess member') AS display_name,
  COUNT(*) AS completed_count
FROM users u
INNER JOIN tasks t ON t.user_id = u.id
WHERE t.completed = 1
  AND t.date BETWEEN ? AND CURRENT_DATE
GROUP BY u.id, COALESCE(NULLIF(TRIM(u.name), ''), 'DirectionLess member')
ORDER BY completed_count DESC, display_name ASC;