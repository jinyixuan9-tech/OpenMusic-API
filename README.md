# OpenMusic API · 小手机独立部署版

> 当前为私有发布准备版本。许可证核查与真实账号验收完成前请勿公开发布。

## 项目来源与致谢

本项目基于 [qq01-hub/Meting-API](https://github.com/qq01-hub/Meting-API) 的 OpenMusic-Meting-API 修改。上游 package.json 标注作者为 `xizeyoupan`，感谢上游维护者及贡献者。QQ 音乐 QRC 歌词解码组件源自 [chthollyphile/folia-major](https://github.com/chthollyphile/folia-major)，保留 AGPL-3.0 许可及修改说明。小手机适配包含双平台接入、独立部署及 Supabase 加密持久化。相关授权核查见 [第三方声明](THIRD_PARTY_NOTICES.md)；署名不等于已取得再分发授权。

## 使用说明

用于个人自托管音乐服务；小手机目前接入网易云音乐与 QQ 音乐。每位用户独立部署、独立登录，不共享账号凭据或服务器。

- [Render + Supabase 部署教程](docs/RABBIT_DEPLOY.md)
- [鉴权说明](docs/OPENMUSIC_AUTH.md)
- [结构化歌词](docs/FOLIA_LYRICS.md)
- [上游及许可证核查](THIRD_PARTY_NOTICES.md)

本地运行：Node.js 22，`npm ci`，配置环境变量后 `npm run start:node`。首次启动必须设置独立的至少 16 字符管理员密码。管理入口 `/admin`，音乐 API `/api`，个人资料库 `/rabbit/library`。

自动化检查：`npm test`。部署应使用本仓库源码或由本仓库 Dockerfile 构建的镜像，不要使用上游旧镜像。
