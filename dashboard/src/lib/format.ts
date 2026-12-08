const accountTimeZone = "Asia/Kolkata";
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Date-only strings ("2027-01-10") are calendar days; full timestamps are read in the account timezone.
function getCalendarParts(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return { year, month, day };
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: accountTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  return {
    year: Number(parts.find((part) => part.type === "year")!.value),
    month: Number(parts.find((part) => part.type === "month")!.value),
    day: Number(parts.find((part) => part.type === "day")!.value),
  };
}

export function formatRupees(amountMinor: number | string) {
  const rupees = Math.round(Number(amountMinor) / 100);
  const sign = rupees < 0 ? "-" : "";
  return `${sign}₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.abs(rupees))}`;
}

export function formatRupeesOrDash(amountMinor: number | string | null | undefined) {
  if (amountMinor === null || amountMinor === undefined) {
    return "–";
  }
  return formatRupees(amountMinor);
}

export function formatRupeesCompact(amountMinor: number | string) {
  const rupees = Math.round(Number(amountMinor) / 100);
  const absolute = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  if (absolute >= 10000000) {
    return `${sign}₹${parseFloat((absolute / 10000000).toFixed(2))}Cr`;
  }
  if (absolute >= 100000) {
    return `${sign}₹${parseFloat((absolute / 100000).toFixed(2))}L`;
  }
  return formatRupees(amountMinor);
}

export function formatShortDate(value: string | Date, today: Date = new Date()) {
  const { year, month, day } = getCalendarParts(value);
  const thisYear = getCalendarParts(today).year;
  const label = `${day} ${monthNames[month - 1]}`;
  return year === thisYear ? label : `${label} ${year}`;
}

export function formatTime(value: string | Date) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: accountTimeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(value));
  const hour = parts.find((part) => part.type === "hour")!.value;
  const minute = parts.find((part) => part.type === "minute")!.value;
  const dayPeriod = parts.find((part) => part.type === "dayPeriod")!.value.toLowerCase();
  return `${hour}:${minute} ${dayPeriod}`;
}

export function formatPhone(phone: string) {
  const digits = String(phone).replace(/\D/g, "");
  const national = digits.length > 10 ? digits.slice(-10) : digits;
  if (national.length !== 10) {
    return String(phone);
  }
  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`;
}

export function formatDueLine(dueDate: string | Date, today: Date = new Date()) {
  return `Due ${formatShortDate(dueDate, today)}`;
}

// periodEnd is exclusive: it is the day the next period starts, so the last day shown is the day before.
export function formatPeriodLine(periodStart: string, periodEnd: string, today: Date = new Date()) {
  const { year, month, day } = getCalendarParts(periodEnd);
  const lastDay = new Date(Date.UTC(year, month - 1, day - 1));
  const lastDayText = lastDay.toISOString().slice(0, 10);
  return `Period ${formatShortDate(periodStart, today)} to ${formatShortDate(lastDayText, today)}`;
}

export function getTodayIso(now: Date = new Date()) {
  const { year, month, day } = getCalendarParts(now);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addDaysToIso(isoDate: string, days: number) {
  const { year, month, day } = getCalendarParts(isoDate);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function formatLongDate(value: string) {
  const { year, month, day } = getCalendarParts(value);
  return `${day} ${monthNames[month - 1]} ${year}`;
}

// periodEnd is exclusive, so the range shown ends the day before it.
export function formatPeriodRange(periodStart: string, periodEnd: string) {
  const start = getCalendarParts(periodStart);
  const last = getCalendarParts(addDaysToIso(periodEnd, -1));
  const startText = `${start.day} ${monthNames[start.month - 1]}${start.year === last.year ? "" : ` ${start.year}`}`;
  return `${startText} to ${last.day} ${monthNames[last.month - 1]} ${last.year}`;
}

export function formatOrdinal(day: number) {
  const lastTwoDigits = day % 100;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 13) {
    return `${day}th`;
  }
  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${day}${suffixes[day % 10] ?? "th"}`;
}

export function formatInitials(fullName: string) {
  return fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export function minorToRupees(amountMinor: number | string) {
  return Math.round(Number(amountMinor) / 100);
}

export function formatRupeeInput(digits: string) {
  if (!digits) {
    return "";
  }
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(digits));
}

export function formatPhoneInput(digits: string) {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}
