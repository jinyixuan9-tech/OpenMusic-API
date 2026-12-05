import { describe, expect, it, vi } from 'vitest'
import store, { selectActiveCookie, selectFmCookie, selectCookieForQuality, selectRequestCookie } from './store.js'

const cookie = (note, userInfo = {}, updatedAt = 1) => ({ note, userInfo, updatedAt })

describe('Meting 全局 Cookie 优先级', () => {
    it('同一时间窗口内相同账号错误日志只保留一条', async () => {
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        const originalLogs = store.apiLogs
        store.apiLogs = []
        try {
            const log = { method: 'GET', path: '/api', status: 403, platform: 'netease', cookieId: 'same-account', code: 'URL_EMPTY_RESULT', error: '账号未返回播放链接' }
            await store.addApiLog(log)
            await store.addApiLog(log)
            expect(store.apiLogs).toHaveLength(1)
        } finally {
            store.apiLogs = originalLogs
            save.mockRestore()
        }
    })

    it('为接口日志补充分流失败分类', async () => {
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        const originalLogs = store.apiLogs
        store.apiLogs = []
        try {
            const log = await store.addApiLog({
                method: 'GET', path: '/api', status: 200, platform: 'netease',
                cookieId: 'retry-account', code: 'URL_EMPTY_RESULT', error: '账号未返回播放链接',
            })
            expect(log.category).toBe('url_failover')
        } finally {
            store.apiLogs = originalLogs
            save.mockRestore()
        }
    })

    it('新增接口日志后立即持久化', async () => {
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        const originalLogs = store.apiLogs
        store.apiLogs = []
        try {
            await store.addApiLog({ method: 'GET', path: '/api', status: 403 })
            expect(save).toHaveBeenCalledTimes(1)
        } finally {
            store.apiLogs = originalLogs
            save.mockRestore()
        }
    })

    it('记录账号普通成功请求和 FM 成功请求次数', async () => {
        const account = { id: 'counter-account', platform: 'netease', requestSuccessCount: 2, fmSuccessCount: 1 }
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        store.cookies.set(account.id, account)
        try {
            await store.recordCookieRequestSuccess(account.id)
            await store.recordCookieFmSuccess(account.id)
            expect(account.requestSuccessCount).toBe(3)
            expect(account.fmSuccessCount).toBe(2)
            expect(save).toHaveBeenCalled()
        } finally {
            store.cookies.delete(account.id)
            save.mockRestore()
        }
    })

    it('Cookie 列表按平台排序且无会员账号排在前面', () => {
        const accounts = [
            { id: 'qishui-vip', platform: 'qishui', userInfo: { isVip: true }, createdAt: 1 },
            { id: 'netease-vip', platform: 'netease', userInfo: { isVip: true }, createdAt: 2 },
            { id: 'netease-free', platform: 'netease', userInfo: { isVip: false }, createdAt: 3 },
            { id: 'kugou-free', platform: 'kugou', userInfo: { isVip: false }, createdAt: 4 },
            { id: 'tencent-free', platform: 'tencent', userInfo: { isVip: false }, createdAt: 5 },
        ]
        const original = new Map(store.cookies)
        try {
            store.cookies.clear()
            accounts.forEach(account => store.cookies.set(account.id, account))
            expect(store.getCookies().map(account => account.id)).toEqual([
                'netease-free', 'tencent-free', 'kugou-free', 'netease-vip', 'qishui-vip',
            ])
        } finally {
            store.cookies.clear()
            original.forEach((account, id) => store.cookies.set(id, account))
        }
    })

    it('共享 SVIP 优先于基础 VIP 和基础非会员', () => {
        const baseVip = cookie('基础 QQ', { isVip: true }, 3)
        const sharedSvip = cookie('contribution:tencent:1', { isVip: true, isSvip: true }, 1)
        expect(selectActiveCookie([baseVip, sharedSvip])).toBe(sharedSvip)
    })

    it('没有共享 SVIP 时基础账号优先于共享 VIP', () => {
        const baseFree = cookie('基础网易', { isVip: false }, 1)
        const sharedVip = cookie('contribution:netease:1', { isVip: true }, 3)
        expect(selectActiveCookie([sharedVip, baseFree])).toBe(baseFree)
    })

    it('同档位按更新时间选择', () => {
        const oldBase = cookie('基础一', {}, 1)
        const newBase = cookie('基础二', {}, 2)
        expect(selectActiveCookie([oldBase, newBase])).toBe(newBase)
    })

    it('FM 优先账号覆盖普通账号选择', () => {
        const fmCookie = cookie('FM账号', {}, 1)
        const newerCookie = cookie('普通账号', {}, 2)
        fmCookie.fmPriority = true

        expect(selectFmCookie([newerCookie, fmCookie])).toBe(fmCookie)
    })

    it('FM 优先账号能播放目标音质时继续使用该账号', () => {
        const fmCookie = cookie('FM账号', { canPlayVip: true }, 1)
        fmCookie.fmPriority = true
        const otherCookie = cookie('普通账号', { canPlayVip: true }, 2)

        expect(selectCookieForQuality([otherCookie, fmCookie], '320', 'netease', true)).toBe(fmCookie)
    })

    it('FM 优先账号会员不足时使用其他可播放账号，但保留 FM 歌曲 ID 由调用方传递', () => {
        const fmCookie = cookie('FM账号', { canPlayVip: false }, 2)
        fmCookie.fmPriority = true
        const vipCookie = cookie('高音质账号', { canPlayVip: true }, 1)

        expect(selectCookieForQuality([fmCookie, vipCookie], '320', 'netease', true)).toBe(vipCookie)
    })

    describe.each(['netease', 'tencent', 'qishui', 'kugou'])('%s 普通账号播放及会员音质边界', (platform) => {
        const account = (id, userInfo, extra = {}) => ({
            id, platform, cookie: id, isActive: true, isValid: true, userInfo, ...extra,
        })
        it.each(['standard', '128', undefined])('普通账号可请求免费音质 %s，会员仍优先', quality => {
            const free = account('free', { canPlayVip: false }, { fmPriority: true })
            const vip = account('vip', { canPlayVip: true })
            for (const preferFm of [false, true]) {
                expect(selectCookieForQuality([free], quality, platform, preferFm)).toBe(free)
                expect(selectCookieForQuality([free, vip], quality, platform, preferFm)).toBe(vip)
            }
        })
        it.each([false, true])('会员音质不会使用普通账号或权益未知账号，FM=%s', preferFm => {
            const free = account('free', { isVip: false })
            const unknown = account('unknown', undefined)
            for (const quality of ['320', 'lossless', 'master']) {
                expect(selectCookieForQuality([free, unknown], quality, platform, preferFm)).toBeNull()
            }
        })
        it('停用、失效、未知资料及 QQ 冷却账号不会被选中', () => {
            const invalid = [
                account('disabled', {}, { isActive: false }),
                account('expired', {}, { isValid: false }),
                account('unknown', undefined),
            ]
            if (platform === 'tencent') invalid.push(account('cooldown', {}, { tencentCooldownUntil: Date.now() + 60000 }))
            expect(selectCookieForQuality(invalid, 'standard', platform)).toBeNull()
        })
        it('免费音质可回退至普通账号，付费音质不可，且排除已尝试凭证', () => {
            const free = account('free', { isVip: false })
            const vip = account('vip', { canPlayVip: true })
            const duplicate = account('duplicate', { canPlayVip: true }, { cookie: 'vip' })
            const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([free, vip, duplicate])
            const getCookie = vi.spyOn(store, 'getCookie').mockImplementation(id => [free, vip, duplicate].find(a => a.id === id))
            try {
                expect(store.getFallbackCookieForQuality(platform, 'standard', 'vip')).toBe(free)
                expect(store.getFallbackCookieForQuality(platform, '320', 'vip')).toBeNull()
                expect(store.getFallbackCookieForQuality(platform, 'standard', ['vip', 'free'])).toBeNull()
            } finally {
                getCookies.mockRestore()
                getCookie.mockRestore()
            }
        })
    })

    it.each(['netease', 'tencent', 'qishui', 'kugou'])('%s FM 回退随机选择 VIP 并跳过非 VIP', (platform) => {
        const preferred = { id: 'preferred', platform, cookie: 'PREFERRED', isActive: true, isValid: true, userInfo: { canPlayVip: false } }
        const free = { id: 'free', platform, cookie: 'FREE', isActive: true, isValid: true, userInfo: { canPlayVip: false } }
        const vip = { id: 'vip', platform, cookie: 'VIP', isActive: true, isValid: true, userInfo: { canPlayVip: true } }
        const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([preferred, free, vip])
        const random = vi.spyOn(Math, 'random').mockReturnValue(0)
        try {
            expect(store.getFallbackCookieForFm(platform, ['preferred'])).toBe(vip)
        } finally {
            getCookies.mockRestore()
            random.mockRestore()
        }
    })

    it('FM 账号失败后进入短暂冷却，成功后恢复可选', async () => {
        const account = { id: 'fm-cooldown', platform: 'netease', cookie: 'FM', isActive: true, isValid: true, userInfo: { canPlayVip: true } }
        const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([account])
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000)
        store.cookies.set(account.id, account)
        try {
            await store.recordCookieFmFailure(account.id)
            expect(store.getActiveCookieForFm('netease')).toBeNull()
            now.mockReturnValue(31001)
            expect(store.getActiveCookieForFm('netease')).toBe(account)
            await store.recordCookieFmSuccess(account.id)
            expect(account.fmCooldownUntil).toBe(0)
        } finally {
            store.cookies.delete(account.id)
            getCookies.mockRestore()
            now.mockRestore()
        }
    })

    it('显式指定 Cookie 时不使用 FM 优先账号', () => {
        const explicitCookie = 'MUSIC_U=explicit'
        const fmCookie = cookie('FM账号')
        fmCookie.fmPriority = true

        expect(selectRequestCookie(explicitCookie, fmCookie)).toBe(explicitCookie)
    })

    it('失败后只选择其他具备目标音质权限的账号，累计次数不禁用账号', async () => {
        const fmCookie = { id: 'fm-test', platform: 'netease', isActive: true, isValid: true, userInfo: { canPlaySvip: true } }
        const backup = { id: 'backup-test', platform: 'netease', isActive: true, isValid: true, userInfo: { canPlaySvip: true } }
        const free = { id: 'free-test', platform: 'netease', isActive: true, isValid: true, userInfo: { canPlaySvip: false } }
        const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([fmCookie, backup, free])
        const saveToFile = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        store.cookies.set(fmCookie.id, fmCookie)
        try {
            expect(store.getFallbackCookieForQuality('netease', 'sky', fmCookie.id)).toBe(backup)
            getCookies.mockReturnValue([fmCookie, free])
            expect(store.getFallbackCookieForQuality('netease', 'sky', fmCookie.id)).toBeNull()
            await store.recordCookieUrlFailure(fmCookie.id)
            await store.recordCookieUrlFailure(fmCookie.id)
            expect(fmCookie.urlErrorCount).toBe(2)
            expect(fmCookie.isValid).toBe(true)
            expect(fmCookie.isActive).toBe(true)
            expect(saveToFile).toHaveBeenCalledTimes(2)
        } finally {
            store.cookies.delete(fmCookie.id)
            getCookies.mockRestore()
            saveToFile.mockRestore()
        }
    })

    it('keeps Tencent slider status across requests and clears it after playback succeeds', async () => {
        const account = { id: 'tencent-slider-test', platform: 'tencent', cookie: 'uin=123;qqmusic_key=test', urlErrorCount: 2 }
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        store.cookies.set(account.id, account)
        try {
            await store.recordCookieUrlFailure(account.id, '0010BrWk2SucQr', true)
            expect(account).toMatchObject({ urlErrorCount: 3, lastFailedSongmid: '0010BrWk2SucQr', tencentVerificationSongmid: '0010BrWk2SucQr' })
            expect(account.tencentSliderCount).toBe(1)
            await store.recordCookieUrlFailure(account.id, 'other-song', false)
            expect(account.tencentSliderCount).toBe(1)
            await store.recordCookieUrlFailure(account.id, 'other-song', true)
            expect(account.tencentSliderCount).toBe(2)
            expect(save).toHaveBeenCalled()
            await store.recordCookieUrlSuccess(account.id)
            expect(account).toMatchObject({ urlErrorCount: 0, lastFailedSongmid: '', tencentVerificationSongmid: '' })
            expect(account.tencentSliderCount).toBe(2)
        } finally {
            store.cookies.delete(account.id)
            save.mockRestore()
        }
    })

    it('clears a stale Tencent slider marker once later requests no longer require verification', async () => {
        const account = { id: 'tencent-stale-test', platform: 'tencent', cookie: 'uin=123;qqmusic_key=test', urlErrorCount: 5, tencentVerificationSongmid: '0010BrWk2SucQr', tencentSliderCount: 1, tencentCooldownUntil: 1 }
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        store.cookies.set(account.id, account)
        try {
            await store.recordCookieUrlFailure(account.id, 'other-song', false)
            expect(account).toMatchObject({ urlErrorCount: 6, lastFailedSongmid: 'other-song', tencentVerificationSongmid: '', tencentCooldownUntil: 0 })
            expect(account.tencentSliderCount).toBe(1)
            expect(save).toHaveBeenCalledTimes(1)

            account.tencentVerificationSongmid = 'live-song'
            account.tencentCooldownUntil = Date.now() + 60000
            await store.clearTencentSliderState(account.id)
            expect(account.tencentVerificationSongmid).toBe('')
            expect(account.tencentCooldownUntil).toBe(0)
            expect(save).toHaveBeenCalledTimes(2)
        } finally {
            store.cookies.delete(account.id)
            save.mockRestore()
        }
    })

    it('temporarily skips slider accounts for normal, FM and quality selection', async () => {
        const account = { id: 'cooldown-test', platform: 'tencent', cookie: 'uin=123', isActive: true, isValid: true, updatedAt: 2, userInfo: { canPlaySvip: true } }
        const backup = { id: 'cooldown-backup', platform: 'tencent', cookie: 'uin=456', isActive: true, isValid: true, updatedAt: 1, userInfo: { canPlayVip: true, canPlaySvip: true } }
        const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([account, backup])
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        const priority = vi.spyOn(store, 'getFmPriorityCookieId').mockReturnValue(account.id)
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000000)
        store.cookies.set(account.id, account)
        try {
            await store.recordCookieUrlFailure(account.id, 'song', true)
            expect(account.tencentCooldownUntil).toBe(4600000)
            expect(account.isValid).toBe(true)
            expect(store.getActiveCookie('tencent')).toBe(backup)
            expect(store.getActiveCookieForFm('tencent')).toBe(backup)
            expect(store.getActiveCookieForQuality('tencent', 'master', true)?.id).toBe(backup.id)
            expect(store.getFallbackCookieForQuality('tencent', 'master', backup.id)).toBeNull()
            now.mockReturnValue(4600000)
            expect(store.getActiveCookie('tencent')).toBe(account)
            await store.recordCookieUrlFailure(account.id, 'song', true)
            await store.recordCookieUrlSuccess(account.id)
            expect(account.tencentCooldownUntil).toBe(0)
            expect(store.getActiveCookieForFm('tencent')).toBe(account)
        } finally {
            store.cookies.delete(account.id)
            getCookies.mockRestore()
            save.mockRestore()
            priority.mockRestore()
            now.mockRestore()
        }
    })

    it('更新 Cookie 内容时同步清空 FM 冷却与错误计数', async () => {
        const account = {
            id: 'fm-reset-cookie',
            platform: 'tencent',
            note: '默认FM',
            cookie: 'uin=o1001; qqmusic_key=OLD',
            isActive: true,
            isValid: true,
            fmErrorCount: 3,
            fmCooldownUntil: Date.now() + 30_000,
        }
        store.cookies.set(account.id, account)
        const save = vi.spyOn(store, 'saveToFile').mockResolvedValue()
        const addLog = vi.spyOn(store, 'addLog').mockResolvedValue()
        try {
            const res = await store.updateCookie(account.id, { cookie: 'uin=o1001; qqmusic_key=NEW' }, 'monitor', true, { trusted: true })
            expect(res.success).toBe(true)
            expect(res.data.fmErrorCount).toBe(0)
            expect(res.data.fmCooldownUntil).toBe(0)
        } finally {
            store.cookies.delete(account.id)
            save.mockRestore()
            addLog.mockRestore()
        }
    })

    it('FM 兜底候选按底层账号身份去重并排除同账号重复记录', () => {
        const dup1 = { id: 'qq-dup-1', platform: 'tencent', cookie: 'uin=o4471; qqmusic_key=K1', isActive: true, isValid: true, userInfo: { userId: 'o4471', canPlayVip: true } }
        const dup2 = { id: 'qq-dup-2', platform: 'tencent', cookie: 'uin=o4471; qqmusic_key=K2', isActive: true, isValid: true, userInfo: { userId: '4471', canPlayVip: true } }
        const dup3 = { id: 'qq-dup-3', platform: 'tencent', cookie: 'uin=o4471; qqmusic_key=K3', isActive: true, isValid: true, userInfo: { userId: '4471', canPlayVip: true } }
        const other = { id: 'qq-other', platform: 'tencent', cookie: 'uin=o9999; qqmusic_key=K4', isActive: true, isValid: true, userInfo: { userId: '9999', canPlayVip: true } }
        const getCookies = vi.spyOn(store, 'getCookies').mockReturnValue([dup1, dup2, dup3, other])
        const random = vi.spyOn(Math, 'random').mockReturnValue(0.6)
        store.cookies.set(dup1.id, dup1)
        try {
            // 去重后候选池只有 [dup1, other]，random=0.6 命中下标 1 (other)，而不是重复的 dup2/dup3
            expect(store.getFallbackCookieForFm('tencent', [])?.id).toBe('qq-other')
            // 排除 dup1 后，同 uin 的 dup2/dup3 也一并排除
            random.mockReturnValue(0)
            expect(store.getFallbackCookieForFm('tencent', ['qq-dup-1'])?.id).toBe('qq-other')
        } finally {
            store.cookies.delete(dup1.id)
            getCookies.mockRestore()
            random.mockRestore()
        }
    })

    it('getApiLogs 自动补充账号备注且不污染原始日志对象', () => {
        const originalLogs = store.apiLogs
        const account = { id: 'note-cookie-id', platform: 'tencent', note: 'QQ音乐扫码登录', userInfo: { nickname: 'QQ用户' } }
        store.cookies.set(account.id, account)
        store.apiLogs = [{ id: 'log-1', platform: 'tencent', cookieId: account.id, code: 'FM_TENCENT_TRACE', error: 'ok' }]
        try {
            const list = store.getApiLogs(10, 0)
            expect(list[0].cookieNote).toBe('QQ音乐扫码登录')
            expect(store.apiLogs[0].cookieNote).toBeUndefined()
        } finally {
            store.cookies.delete(account.id)
            store.apiLogs = originalLogs
        }
    })
})
