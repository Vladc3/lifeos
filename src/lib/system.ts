// NFR-05 and NFR-06: small rules of the System settings.

/** Local date and "HH:MM:SS"; no colons, Windows does not allow them. */
export function backupFileName(today: string, time: string): string {
  return `life-os-${today}-${time.replace(/:/g, "")}.db`;
}

/** Same rule as src-tauri/src/pin.rs, which has the last word. */
export function checkNewPin(
  pin: string,
  repeated: string,
): "format" | "mismatch" | null {
  if (!/^[0-9]{4,12}$/.test(pin)) return "format";
  return pin === repeated ? null : "mismatch";
}
