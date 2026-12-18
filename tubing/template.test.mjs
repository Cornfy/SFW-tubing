import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { compileTemplate, prepareTemplate, renderTemplate } from "../src/main/template.ts";

const template = {
  _extra: { regions: [["USA", "US", "us"]], sub_urls: [["Existing", "https://example.org"]] },
  outbounds: [
    { type: "selector", tag: "Default", outbounds: ["<all-region-groups>", "<other-proxies>"] },
    { type: "selector", tag: "USA", outbounds: ["<us-proxies>"], _hide_if_empty: true },
    "<dynamic-region-groups>",
  ],
};
const source = JSON.stringify(template);
test("inline source keeps subscriptions when overrides are blank", async () => {
  assert.deepEqual(await prepareTemplate({ source, subscriptions: " " }, assert.fail), { text: source, plain: false });
});
test("remote template supports multiple overrides", async () => {
  const result = await prepareTemplate({
    source: "https://example.org/template", subscriptions: " https://one.test\r\n\nhttps://two.test ",
  }, async () => source);
  assert.deepEqual(JSON.parse(result.text)._extra.sub_urls, [["Sub 1", "https://one.test"], ["Sub 2", "https://two.test"]]);
});
test("reject invalid templates and non-web subscriptions", async () => {
  for (const text of ['{"_extra":null}', '{"_extra":[]}', '{"_extra":', "file:///invalid", '{"_extra":{},"outbounds":[]}']) {
    await assert.rejects(prepareTemplate({source: text, subscriptions: ""}, assert.fail));
  }
  await assert.rejects(prepareTemplate({source, subscriptions:"file:///invalid"}, assert.fail));
});
test("inline and downloaded plain configurations bypass compilation and retain their source", async () => {
  const text = '  {"endpoints":[{"type":"tailscale","tag":"tailnet"}]}\n';
  for (const source of [text, "https://example.org/config"]) {
    const prepared = await prepareTemplate({ source, subscriptions: " " }, async () => text, true);
    assert.deepEqual(prepared, { text, plain: true });
    let checked;
    assert.equal(await renderTemplate(prepared, assert.fail, async value => { checked = value; }), text);
    assert.equal(checked, text);
  }
});

test("trailing commas are accepted without changing quoted content", async () => {
  const source = '{"_extra":{"sub_urls":[["a,}","https://example.org",]],},"outbounds":[],}';
  const prepared = await prepareTemplate({ source, subscriptions: "" }, assert.fail);
  assert.equal(JSON.parse(prepared.text)._extra.sub_urls[0][0], "a,}");
});

test("plain sources reject overrides, invalid configs and remote type changes", async () => {
  await assert.rejects(prepareTemplate({ source: "{}", subscriptions: "https://one.test" }, assert.fail), /Leave subscription/);
  const remote = { source: "https://example.org/config", subscriptions: "" };
  await assert.rejects(prepareTemplate(remote, async () => source, true), /type changed/);
  await assert.rejects(prepareTemplate(remote, async () => "{}", false), /type changed/);
  const plain = await prepareTemplate(remote, async () => "{}", true);
  await assert.rejects(renderTemplate(plain, assert.fail, async () => { throw Error("invalid"); }), /invalid/);
});

test("subscription processing failures cannot fall back to plain configuration", async () => {
  const prepared = await prepareTemplate({ source, subscriptions: "" }, assert.fail);
  await assert.rejects(renderTemplate(prepared, async () => { throw Error("compile failed"); }, assert.fail), /compile failed/);
});

const exe = process.env.TEMPLATE_BINARY;
test("real core expands regions, hides empty groups and rejects bad feeds", { skip: !exe }, async (t) => {
  let nodes = ["US01", "DE01"];
  const server = createServer((_req, res) => res.end(nodes.map(name =>
    `trojan://password@example.org:443?sni=example.org#${name}`).join("\n")));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const input = await prepareTemplate({source, subscriptions: `http://127.0.0.1:${server.address().port}`}, assert.fail);
  const compile = async () => JSON.parse(await compileTemplate(exe, input.text));
  const config = await compile();
  assert.equal(config._extra, undefined);
  assert.deepEqual(config.outbounds[0].outbounds, ["USA", "DE01"]);
  nodes = ["DE01"];
  assert.deepEqual((await compile()).outbounds[0].outbounds, ["DE01"]);
  nodes = [];
  await assert.rejects(compile());
});
