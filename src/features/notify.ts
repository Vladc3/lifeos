import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

/** A system notification. False = the system does not allow them. */
export async function notify(content: {
  title: string;
  body: string;
}): Promise<boolean> {
  const allowed =
    (await isPermissionGranted()) || (await requestPermission()) === "granted";
  if (allowed) sendNotification(content);
  return allowed;
}
