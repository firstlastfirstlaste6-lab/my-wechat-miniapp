// app.js
// =====================================================
// 后端接口（全部基于源码核对）：
//   登录:    POST /applet/auth/login
//            入参: { code, userInfo: { nickname, avatarUrl } }
//            返回: { code:200, data: { token, userInfoVO:{nickname,avatarUrl,openId,phone} } }
//   提交预约: POST /applet/reservation/launch
//            入参: { startTime:"yyyy-MM-dd HH:mm", rate:整数, remark:"" }
//   查预约:  GET  /applet/reservation/getListByWx
//            返回: [{id,rate,remark,startTime,status(1待审/2通过/3取消/4结束),createDate}]
//   取消预约: GET  /applet/reservation/cancelByWx?id=xxx  (仅 status=1 可取消)
//   门店配置: GET  /applet/store/config?storeId=xxx  ← 需程序员新增
//            返回: { timeSlots:[], rateOptions:[], defaultRoomId, storeName, address }
//   聊天:    WebSocket wss://31apple.com/ws/chat/{storeId}/{roomId}
//            ⚠️ 普通用户【不带token】连接，带token会因非管理员被拦截器拒绝
// =====================================================
App({
  globalData: {
    userInfo: null,
    token: null,
    storeId: null,
    BASE_URL: 'https://31apple.com'
  },

  onLaunch(options) {
    // 1. 恢复登录态
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')
    if (token) {
      this.globalData.token = token
      this.globalData.userInfo = userInfo || null
    }

    // 2. 扫码进入：从 scene 解析 storeId，写入缓存后 return，避免被下面的缓存读取覆盖
    if (options.scene === 1011 || options.scene === 1047) {
      const q = (options.query && options.query.q) ? decodeURIComponent(options.query.q) : ''
      const match = q.match(/storeId=(\d+)/)
      if (match) {
        this.globalData.storeId = match[1]
        wx.setStorageSync('storeId', match[1])
        return
      }
    }

    // 3. 非扫码：从缓存恢复 storeId
    const cached = wx.getStorageSync('storeId')
    if (cached) this.globalData.storeId = cached
  },

  // 统一 HTTP 请求
  request(options) {
    const token = this.globalData.token
    return new Promise((resolve, reject) => {
      wx.request({
        url: this.globalData.BASE_URL + options.url,
        method: options.method || 'GET',
        data: options.data || {},
        header: {
          'Content-Type': 'application/json',
          'Authorization': token ? 'Bearer ' + token : ''
        },
        success: (res) => {
          if (res.statusCode === 200) {
            resolve(res.data)
          } else if (res.statusCode === 401) {
            this.globalData.token = null
            this.globalData.userInfo = null
            wx.removeStorageSync('token')
            wx.removeStorageSync('userInfo')
            wx.reLaunch({ url: '/pages/profile/index' })
            reject(new Error('登录已过期'))
          } else {
            reject(new Error((res.data && res.data.message) || '请求失败'))
          }
        },
        fail() {
          reject(new Error('网络错误，请检查连接'))
        }
      })
    })
  }
})
