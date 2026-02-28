// pages/index/index.js
const app = getApp()

Page({
  data: {
    storeId: null,
    storeInfo: {}
  },

  onLoad(options) {
    // 支持页面路由参数带 storeId（如 pages/index/index?storeId=1）
    if (options.storeId) {
      app.globalData.storeId = options.storeId
      wx.setStorageSync('storeId', options.storeId)
    }
    const storeId = app.globalData.storeId || wx.getStorageSync('storeId')
    this.setData({ storeId: storeId || null })
    if (storeId) this.loadStoreInfo(storeId)
  },

  onShow() {
    const storeId = app.globalData.storeId || wx.getStorageSync('storeId')
    // storeId 发生变化时重新加载（比如用户扫了新门店的码）
    if (storeId && storeId !== this.data.storeId) {
      this.setData({ storeId })
      this.loadStoreInfo(storeId)
    }
    if (!storeId && this.data.storeId) {
      this.setData({ storeId: null, storeInfo: {} })
    }
  },

  // 调用门店配置接口（需程序员新增 /applet/store/config）
  // 静默失败：接口未上线时不影响首页主流程
  loadStoreInfo(storeId) {
    app.request({
      url: '/applet/store/config?storeId=' + storeId,
      method: 'GET'
    }).then(res => {
      if (res.code === 200 && res.data) {
        this.setData({ storeInfo: res.data })
      }
    }).catch(() => {})
  },

  goSignUp() {
    if (!this.data.storeId) {
      wx.showToast({ title: '请先扫码进入门店', icon: 'none' })
      return
    }
    if (!app.globalData.token) {
      wx.showModal({
        title: '需要登录',
        content: '预约需要先登录，是否前往登录？',
        success(res) {
          if (res.confirm) wx.switchTab({ url: '/pages/profile/index' })
        }
      })
      return
    }
    wx.navigateTo({ url: '/pages/signUp/index?storeId=' + this.data.storeId })
  },

  goChat() {
    wx.switchTab({ url: '/pages/chat/index' })
  },

  openNavigation() {
    const { storeInfo } = this.data
    if (storeInfo.latitude && storeInfo.longitude) {
      wx.openLocation({
        latitude: parseFloat(storeInfo.latitude),
        longitude: parseFloat(storeInfo.longitude),
        name: storeInfo.storeName || '门店',
        address: storeInfo.address || ''
      })
    } else {
      wx.showToast({ title: '暂无导航信息', icon: 'none' })
    }
  }
})
