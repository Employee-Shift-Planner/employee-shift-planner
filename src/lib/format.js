// Display formatting shared by the planner screens. Everything here takes API
// values (ISO date-times, "HH:mm:ss" TimeOnly strings) and returns the exact
// strings the design calls for.

const SHORT_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
export const organizationTimeZone = () => localStorage.getItem("organization-timezone") || process.env.REACT_APP_ORGANIZATION_TIME_ZONE || "America/Jamaica";
export const organizationCurrency = () => localStorage.getItem("organization-currency") || process.env.REACT_APP_ORGANIZATION_CURRENCY || "JMD";

/** Convert a timezone-less form value into an instant in the saved organization timezone. */
export const toOrganizationInstant = (value) => {
  if (!value || /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return value;
  const normalized = value.length === 16 ? `${value}:00` : value;
  const assumedUtc = new Date(`${normalized}Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone:organizationTimeZone(), year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23",
  }).formatToParts(assumedUtc).filter(x => x.type !== "literal").map(x => [x.type, x.value]));
  const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return new Date(assumedUtc.getTime() - (represented - assumedUtc.getTime())).toISOString();
};

/** Start of the configured seven-day work week. */
export const startOfWeek = (date = new Date(), startDay = Number(localStorage.getItem("organization-week-start") ?? 1)) => {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  day.setDate(day.getDate() - ((day.getDay() - startDay + 7) % 7));
  return day;
};

/** A local YYYY-MM-DD string — safe to send as a query parameter. */
export const toDateParam = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;

/** "MON 7" — the weekly calendar's column headings. */
export const formatDayHeading = (date) =>
  `${SHORT_DAYS[date.getDay()]} ${date.getDate()}`;

/** "September 7–13, 2026" — the Schedule page subtitle. */
export const formatWeekRange = (weekStart) => {
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);

  const month = weekStart.toLocaleDateString(undefined, { month: "long" });
  const endMonth = end.toLocaleDateString(undefined, { month: "long" });
  const year = end.getFullYear();

  return month === endMonth
    ? `${month} ${weekStart.getDate()}–${end.getDate()}, ${year}`
    : `${month} ${weekStart.getDate()} – ${endMonth} ${end.getDate()}, ${year}`;
};

export const timeFormat = () => localStorage.getItem("planner-time-format") === "24" ? "24" : "12";

export const formatClock = (timeOnly) => {
  const [hour, minute] = String(timeOnly).split(":");
  if (timeFormat() === "24") return `${hour.padStart(2, "0")}:${minute}`;
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
};

const clock = (instant) => formatClock(toOrganizationDateTimeInput(instant).slice(11));
export const formatShiftRange = (start, end) => `${clock(start)}–${clock(end)}`;
export const formatShiftRangeLong = formatShiftRange;

/** Convert an instant to the organization's wall-clock value for datetime-local inputs. */
export const toOrganizationDateTimeInput = (value) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: organizationTimeZone(),
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(value)).filter(({ type }) => type !== "literal").map(({ type, value: part }) => [type, part])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

/** "MON 7" from an ISO date-time. */
export const formatShiftDay = (startIso) => formatDayHeading(new Date(startIso));

/** "8a" / "8:30a" — the compact labels inside availability cells. */
const shortTime = (timeOnly) => {
  if (timeFormat() === "24") return formatClock(timeOnly);
  const [rawHours, rawMinutes] = String(timeOnly).split(":");
  const hours = Number(rawHours);
  const minutes = Number(rawMinutes);
  const suffix = hours < 12 ? "a" : "p";
  const display = hours % 12 === 0 ? 12 : hours % 12;
  return minutes ? `${display}:${String(minutes).padStart(2, "0")}${suffix}` : `${display}${suffix}`;
};

/** The text inside one availability cell. */
export const formatAvailabilityCell = ({ isAvailable, startTime, endTime }) => {
  if (!isAvailable) return "Unavailable";
  if (startTime && endTime) return `${shortTime(startTime)}–${shortTime(endTime)}`;
  return "Flexible";
};

/** "JMD 428K" — the labour-cost metric, abbreviated to fit its tile. */
export const formatCurrencyCompact = (amount, currency = organizationCurrency()) => {
  const value = Number(amount) || 0;
  if (Math.abs(value) >= 1_000_000) return `${currency} ${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${currency} ${Math.round(value / 1_000)}K`;
  return `${currency} ${Math.round(value)}`;
};

/** Full monetary value with an explicit ISO code, avoiding ambiguous "$" labels. */
export const formatCurrency = (amount, currency = organizationCurrency()) => new Intl.NumberFormat(undefined, {
  style: "currency",
  currency,
  currencyDisplay: "code",
  maximumFractionDigits: 2,
}).format(Number(amount) || 0);

export const formatHours = (hours) => `${Math.round(Number(hours) || 0)}h`;

export const formatPercent = (value) => `${Math.round(Number(value) || 0)}%`;

/**
 * A stable accent colour per employee, so the same person keeps the same colour
 * across the calendar and the roster. The API's AssignedColor wins when it
 * names one of the palette tones.
 */
const TONES = ["blue", "green", "purple", "orange", "red"];

export const toneFor = (key, assignedColor) => {
  if (assignedColor && TONES.includes(String(assignedColor).toLowerCase())) {
    return String(assignedColor).toLowerCase();
  }
  const text = String(key ?? "");
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return TONES[hash % TONES.length];
};
