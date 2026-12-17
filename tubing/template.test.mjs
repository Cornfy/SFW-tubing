import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { compileTemplate, prepareTemplate } from "../src/main/template.ts";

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
  assert.equal(await prepareTemplate({ source, subscriptions: " " }, assert.fail), source);
});
test("remote template supports multiple overrides", async () => {
  const result = await prepareTemplate({
    source: "https://example.org/template", subscriptions: " https://one.test\r\n\nhttps://two.test ",
  }, async () => source);
  assert.deepEqual(JSON.parse(result)._extra.sub_urls, [["Sub 1", "https://one.test"], ["Sub 2", "https://two.test"]]);
});
test("reject invalid templates and non-web subscriptions", async () => {
  for (const text of ["{}", "file:///invalid", '{"_extra":{},"outbounds":[]}']) {
    await assert.rejects(prepareTemplate({source: text, subscriptions: ""}, assert.fail));
  }
  await assert.rejects(prepareTemplate({source, subscriptions:"file:///invalid"}, assert.fail));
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
  const compile = async () => JSON.parse(await compileTemplate(exe, input));
  const config = await compile();
  assert.equal(config._extra, undefined);
  assert.deepEqual(config.outbounds[0].outbounds, ["USA", "DE01"]);
  nodes = ["DE01"];
  assert.deepEqual((await compile()).outbounds[0].outbounds, ["DE01"]);
  nodes = [];
  await assert.rejects(compile());
});
