// The reporting day is UTC: event_logs.created_at is a naive TIMESTAMP holding
// UTC, and the dashboard truncates on it. Range boundaries must be expressed in
// the same clock rather than the container's local zone.

// Inclusive end of a "YYYY-MM-DD" reporting day, in UTC. The previous
// `setHours(23,59,59,999)` resolved in the container's local zone, so the two
// ends of the window came from different clocks — harmless only while TZ happens
// to be UTC, and silently three hours short the day someone sets TZ=Europe/Kiev.
// `slice(0, 10)` tolerates a full ISO datetime as well as a bare date.
export const endOfDayUtc = (day: string): Date =>
  new Date(`${day.slice(0, 10)}T23:59:59.999Z`);
