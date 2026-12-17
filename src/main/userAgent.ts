import { preferredLocale } from "./locale";

const applicationName = process.platform === "linux" ? "SFL" : "Tubing";

export function userAgent(): string {
  return `${applicationName} (core ${__APP_VERSION__}; language ${preferredLocale().replaceAll("-", "_")})`;
}
