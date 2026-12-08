// Month-end due days clamp to the last day of the month, matching private.due_date_in_month.
export function dueDateInMonth(year: number, month: number, dueDay: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dueDay, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function dueDatesAfter(dueDay: number, afterDate: string, count: number) {
  const [afterYear, afterMonth] = afterDate.split("-").map(Number);
  const dueDates: string[] = [];
  let monthOffset = 0;
  while (dueDates.length < count) {
    const shifted = new Date(Date.UTC(afterYear, afterMonth - 1 + monthOffset, 1));
    const candidate = dueDateInMonth(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, dueDay);
    if (candidate > afterDate) {
      dueDates.push(candidate);
    }
    monthOffset += 1;
  }
  return dueDates;
}

// The move-in date is the first rent due. The owner sees the due after it, with its period (end exclusive).
export function describeRentSchedule(moveInDate: string) {
  const dueDay = Number(moveInDate.split("-")[2]);
  const [nextDue, periodEnd] = dueDatesAfter(dueDay, moveInDate, 2);
  return { dueDay, nextDue, periodEnd };
}
