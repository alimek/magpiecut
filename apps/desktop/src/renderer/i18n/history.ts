const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

/** Compare local calendar days so midnight and daylight saving changes work alike. */
export function historyDates(language: "en" | "pl") {
  const relative = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const calendar = new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const clock = new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const label = (date: Date) => {
    const days = (day(date) - day(new Date())) / 86_400_000;
    return days === 0 || days === -1 ? relative.format(days, "day") : calendar.format(date);
  };
  return {
    changed: (iso: string) =>
      (language === "pl" ? "zmieniono " : "changed ") + label(new Date(iso)),
    dateTime: (iso: string) => {
      const date = new Date(iso);
      const name = label(date);
      return name.charAt(0).toUpperCase() + name.slice(1) + ", " + clock.format(date);
    },
  };
}
