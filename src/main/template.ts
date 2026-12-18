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
  expectedPlain?: boolean,
): Promise<{ text: string; plain: boolean }> {
  const source = input.source.trim();
  let text = input.source;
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
    // sing-box accepts trailing commas. Skip quoted strings and pass plain sources to the core unchanged.
    const json = text.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/gu, token => token === "," ? "" : token);
    template = JSON.parse(json);
  } catch {
    throw new Error("Invalid template JSON");
  }
  if (!template || typeof template !== "object" || Array.isArray(template)) {
    throw new Error("Expected a JSON configuration object");
  }
  const plain = !Object.prototype.hasOwnProperty.call(template, "_extra");
  if (expectedPlain !== undefined && plain !== expectedPlain) {
    throw new Error("Remote configuration type changed. Import the new source separately.");
  }
  const urls = input.subscriptions.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (plain) {
    if (urls.length) throw new Error("Plain configurations have no _extra. Leave subscription URLs blank.");
    return { text, plain };
  }
  const extra = template._extra;
  if (!extra || typeof extra !== "object" || Array.isArray(extra) || !Array.isArray(template.outbounds)) {
    throw new Error("Template requires _extra and outbounds");
  }
  if (urls.length) extra.sub_urls = urls.map((url, i) => [`Sub ${i + 1}`, url]);
  if (!Array.isArray(extra.sub_urls) || !extra.sub_urls.length) {
    throw new Error("Enter a subscription URL or set _extra.sub_urls");
  }
  for (const pair of extra.sub_urls) {
    if (!Array.isArray(pair) || typeof pair[1] !== "string") throw new Error("Invalid _extra.sub_urls");
    requireWebURL(pair[1]);
  }
  return { text: JSON.stringify(template), plain };
}

export async function renderTemplate(
  prepared: Awaited<ReturnType<typeof prepareTemplate>>,
  compile: (source: string) => Promise<string>,
  validate: (config: string) => Promise<void>,
): Promise<string> {
  const content = prepared.plain ? prepared.text : await compile(prepared.text);
  await validate(content);
  return content;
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
