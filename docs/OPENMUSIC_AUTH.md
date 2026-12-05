# 小手机部署版鉴权

管理接口仅接受网页登录会话（X-Auth-Username 和 X-Auth-Token），不接受 Bearer API Token。汽水扫码验证 iframe 保留短期会话能力凭证。

音乐 `/api`、资料库 `/rabbit/library` 使用 Bearer Token。现有小手机客户端不发送短期签名，管理员须在后台设置关闭 OpenMusic 短期签名校验；关闭后仍须有效 Token，不允许匿名访问。其他支持签名的客户端可保留该开关。不要把 Token 放进 URL、公开配置或日志。个人资料库须在创建 Token 时明确勾选 Rabbit Float 权限；可选环境变量可进一步绑定内部 Token ID 与音乐账号 ID。

Token 只用于本人独立部署的服务，泄露后应立即删除并重建。使用 HTTPS，不共享个人账号。后台密码、数据库密钥、存储加密密钥均不得填写到小手机。
