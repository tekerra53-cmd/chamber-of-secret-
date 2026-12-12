const nigeriaUtcOffsetMilliseconds = 60 * 60 * 1000;

export function parseNigeriaDateTime(value: string) {
  const wallClockAsUtc = new Date(`${value}:00.000Z`);
  if (
    Number.isNaN(wallClockAsUtc.getTime()) ||
    wallClockAsUtc.toISOString().slice(0, 16) !== value
  ) {
    throw new Error("Enter a valid Nigeria date and time (WAT)");
  }
  return new Date(wallClockAsUtc.getTime() - nigeriaUtcOffsetMilliseconds);
}

export function formatNigeriaDateTimeInput(value: string) {
  const utcDate = new Date(value);
  if (Number.isNaN(utcDate.getTime())) throw new Error("Invalid saved voting schedule");
  return new Date(utcDate.getTime() + nigeriaUtcOffsetMilliseconds)
    .toISOString()
    .slice(0, 16);
}
