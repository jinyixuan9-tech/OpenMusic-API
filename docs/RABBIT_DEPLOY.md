# Render + Supabase 独立部署

1. 自己创建 Supabase 项目，在 SQL Editor 执行 `supabase/init.sql`。在项目设置取得项目 URL 和服务端 secret key（或 legacy service_role key），不要使用 publishable/anon key。不要公开这些值。
2. 本地执行 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` 生成 64 位十六进制存储密钥，安全备份。不要随意替换，否则无法恢复旧快照。
3. Render 创建 Blueprint，选择自己的本仓库副本，使用 `render.yaml`。填写管理员强密码（至少 16 字符）、Supabase URL、secret 和存储密钥。仅运行一个实例。也可手动创建 Docker Web Service，使用同一组环境变量。
4. 部署成功后访问 HTTPS 服务地址 + `/admin`，使用自己的管理员账号登录。在后台分别扫描网易云、QQ 音乐登录二维码并验证账号。不要把二维码或 Cookie 发给其他人。
5. 在设置中关闭 OpenMusic 短期签名校验（小手机现有客户端仅发送 Bearer）；仍需要有效 Token。创建 API Token，勾选允许读取私人音乐资料库（Rabbit Float）。复制完整 Token 明文到自己的小手机音乐设置，填写 HTTPS 服务根地址并启用 OpenMusic。不要填写管理员密码或 Supabase 密钥。
6. 测试两平台搜索、播放、歌词、评论、个人歌单。只有一个有效账号时资料库自动选择；多个账号需设置 `RABBIT_NETEASE_COOKIE_ID` / `RABBIT_TENCENT_COOKIE_ID` 明确绑定内部 Cookie ID。可选 `RABBIT_LIBRARY_TOKEN_ID` 限制内部 Token ID，而不是 Token 明文。
7. 重新部署同一服务，确认登录账号仍在、Token 仍有效、两平台仍可播放。免费实例可能休眠，首次请求需要唤醒；音乐平台凭证本身过期时仍须重新扫码。

故障：401 检查 Token 和签名开关；403 检查资料库授权；422 检查账号选择及有效性；启动时云存储错误检查表、密钥和 URL，不要删除数据库来解决。旧管理员密码保存在快照中，修改环境变量不会重置已存在的管理员。不要多实例并发共享同一状态表。服务仅供本人依法使用，遵守音乐平台条款及访问权限。

本教程为发布准备草案，真实账号独立部署验收尚未完成。
