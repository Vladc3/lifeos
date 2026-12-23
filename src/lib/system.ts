// NFR-05 and NFR-06: small rules of the System settings.

/** Local date and "HH:MM:SS"; no colons, Windows does not allow them. */
export function backupFileName(today: string, time: string): string {
  return `life-os-${today}-${time.replace(/:/g, "")}.db`;
}

/** SYS-04: made before an update, next to the database. */
export function updateBackupName(
  version: string,
  today: string,
  time: string,
): string {
  return backupFileName(today, time).replace(
    "life-os-",
    `life-os-before-update-from-${version}-`,
  );
}

/** Same rule as src-tauri/src/pin.rs, which has the last word. */
export function checkNewPin(
  pin: string,
  repeated: string,
): "format" | "mismatch" | null {
  if (!/^[0-9]{4,12}$/.test(pin)) return "format";
  return pin === repeated ? null : "mismatch";
}
