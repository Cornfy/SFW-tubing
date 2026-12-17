import { execFile } from "node:child_process";

export interface TemplateSource {
  source: string;
  subscriptions: string;
}

function requireWebURL(value: string) {
  if (!URL.canParse(value) || !["https:", "http:"].includes(new URL(value).protocol)) {
    throw new Error("Expected an HTTP(S) URL");
  }
}

export async function prepareTemplate(
  input: TemplateSource,
  download: (url: string) => Promise<string>,
): Promise<string> {
  const source = input.source.trim();
  let text = source;
  if (!source.startsWith("{")) {
    requireWebURL(source);
    try {
      text = await download(source);
    } catch {
      throw new Error("Template download failed");
    }
  }
  let template;
  try {
    template = JSON.parse(text);
  } catch {
    throw new Error("Invalid template JSON");
  }
  const extra = template?._extra;
  if (!extra || typeof extra !== "object" || Array.isArray(extra) || !Array.isArray(template.outbounds)) {
    throw new Error("Template requires _extra and outbounds");
  }
  const urls = input.subscriptions.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (urls.length) extra.sub_urls = urls.map((url, i) => [`Sub ${i + 1}`, url]);
  if (!Array.isArray(extra.sub_urls) || !extra.sub_urls.length) {
    throw new Error("Enter a subscription URL or set _extra.sub_urls");
  }
  for (const pair of extra.sub_urls) {
    if (!Array.isArray(pair) || typeof pair[1] !== "string") throw new Error("Invalid _extra.sub_urls");
    requireWebURL(pair[1]);
  }
  return JSON.stringify(template);
}

export function compileTemplate(executable: string, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(executable, [], {
      windowsHide: true,
      timeout: 180_000,
      maxBuffer: 32 * 1024 * 1024,
      encoding: "utf8",
    }, (error, output) => {
      if (error || !output) {
        reject(new Error("Template processing failed. Check subscriptions, filters and network."));
      } else {
        resolve(output);
      }
    });
    child.stdin?.on("error", () => reject(new Error("Cannot send template to compiler")));
    child.stdin?.end(text);
  });
}
