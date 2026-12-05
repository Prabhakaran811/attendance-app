import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

if (process.env.CAPACITOR_PLATFORM_NAME === "android") {
  const source = new URL("../resources/android-launcher/", import.meta.url);
  const destination = new URL("../android/app/src/main/res/", import.meta.url);
  cpSync(fileURLToPath(source), fileURLToPath(destination), { recursive: true });

  const configFile = new URL("../android/app/src/main/assets/capacitor.config.json", import.meta.url);
  const { appName } = JSON.parse(readFileSync(configFile, "utf8"));
  const label = appName.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const stringsFile = new URL("values/strings.xml", destination);
  const strings = readFileSync(stringsFile, "utf8");
  const updated = strings.replace(
    /(<string name="(?:app_name|title_activity_main)">)[^<]*(<\/string>)/g,
    (_match, opening, closing) => opening + label + closing,
  );
  if (updated !== strings) writeFileSync(stringsFile, updated);
}
