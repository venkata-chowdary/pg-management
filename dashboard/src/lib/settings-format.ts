export function describeOffset(day: number) {
  if (day === 0) return "On due date";
  if (day < 0) return `${-day} ${day === -1 ? "day" : "days"} before due date`;
  return `${day} ${day === 1 ? "day" : "days"} after`;
}

export function summariseOffsets(offsets: number[]) {
  const before = offsets.filter((day) => day < 0).map((day) => -day);
  const after = offsets.filter((day) => day > 0);
  const parts = [];
  if (before.length > 0) parts.push(`${before.join(", ")} before`);
  if (offsets.includes(0)) parts.push("due");
  if (after.length > 0) parts.push(`${after.join(", ")} after`);
  return parts.join(", ");
}

export function formatClock(time: string) {
  const [hourText, minuteText] = time.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "pm" : "am";
  return `${hour % 12 === 0 ? 12 : hour % 12}:${minuteText} ${suffix}`;
}

export function describeLastCheck(lastCheckedAt: string | null) {
  if (!lastCheckedAt) return "Waiting for the first daily check";
  const minutes = Math.floor((Date.now() - new Date(lastCheckedAt).getTime()) / 60000);
  if (minutes < 1) return "Checked just now";
  if (minutes < 60) return `Checked ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Checked ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `Checked ${Math.floor(hours / 24)} days ago`;
}
