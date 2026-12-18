# Tubing for Windows

Windows x64 的第三方 sing-box 客户端，基于 [SagerNet 桌面端](https://github.com/SagerNet/sing-box-for-desktop) 和 sing-box v1.14.10。由 Cornfy 独立维护，与 SagerNet 无隶属关系，不代表上游。请在本仓库反馈问题。原项目版权及许可见 LICENSE。

## 模板配置

在新建配置中选择「模板」，粘贴可信的模板 JSON 或 HTTP(S) 地址。导入含 `_extra` 的 JSON 文件也会预选模板类型。不含 `_extra` 的普通 JSON 配置也能作为模板导入，订阅地址须留空，客户端会直接调用内核校验。远程来源刷新时若在普通配置和订阅模板之间切换，请重新导入。

对于订阅模板，每行可填写一个订阅地址，留空时使用模板的 `_extra.sub_urls`。首次保存需要至少一个可用节点。

```json
{
  "_extra": {
    "regions": [["美国", "美国|(^|[^a-z])USA?([^a-z]|$)", "us"]]
  },
  "outbounds": [
    {"type":"selector","tag":"默认","outbounds":["<all-region-groups>","<other-proxies>"]},
    {"type":"selector","tag":"美国","_hide_if_empty":true,"outbounds":["<us-proxies>"]},
    "<dynamic-region-groups>"
  ]
}
```

编辑模板可修改来源、订阅覆盖和更新间隔。手动或定时更新会重新下载远程模板、生成配置并调用内核校验。下载、解析或校验失败时保留上次的配置。查看内容展示生成结果。导出模板会重新读取来源并包含订阅地址，请勿公开分享。模板及覆盖地址保存在本机设置数据库中，生成的配置也可能包含凭据。

## 构建与发布

- `build-config.json` 锁定内核仓库、提交和桌面端基线。修改内核时，先确认该提交的 `clients/desktop` 与桌面基线一致。
- 递归初始化子模块后，在仓库根目录先运行 `git -C ../sing-box apply ../SFW-tubing/patches/windows-brand.patch`（仅用于独立的 Windows 构建检出），再运行 `git -C dashboard apply ../patches/dashboard-template.patch`。补丁只需应用一次。更新 Dashboard 后先用 `git apply --check` 检查兼容性。
- Windows 构建使用同级目录 `sing-box`，版本见 `version.json`、`package.json` 和 `rust-toolchain.toml`。安装锁定依赖后执行 `pnpm run package:win x64`。签名配置读取本地忽略文件 `signing.local.json` 的 `windows.certificateFile` 和 `windows.certificatePassword`。
- Actions 使用 `WINDOWS_CERTIFICATE_BASE64` 和 `WINDOWS_CERTIFICATE_PASSWORD`。更换证书时同步更新工作流中的 SHA-256 指纹。自签名证书不会自动取得 Windows 公共信任。
- 推送 `release/template` 会构建并发布。工作流出现在默认分支后，也可手动选择发布分支验证，默认不发布。功能分支不触发发布。
- `node tubing/template.test.mjs` 运行输入测试。设置 `TEMPLATE_BINARY` 为本机辅助程序路径，还会通过回环 HTTP 运行真实订阅转换测试。

## License

```
Copyright (C) 2022 by nekohasekai <contact-sagernet@sekai.icu>

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program. If not, see <http://www.gnu.org/licenses/>.

In addition, no derivative work may use the name or imply association
with this application without prior consent.
```
