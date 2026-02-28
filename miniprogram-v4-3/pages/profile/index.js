// pages/profile/index.js
//
// 登录接口: POST /applet/auth/login
// 入参: { code, userInfo: { nickname, avatarUrl } }
// 返回: { code:200, data: { token, userInfoVO: { nickname, avatarUrl, openId, phone } } }
//
// 微信新版登录方案（基础库2.27.1+，getUserProfile/getUserInfo均已废弃）：
// 步骤：
//   1. 用户点击 open-type="chooseAvatar" 按钮选头像 → onChooseAvatar 回调
//   2. 用户在 type="nickname" 输入框填昵称 → onNicknameInput 回调
//   3. 用户点击"完成登录" → submitLogin：调wx.login拿code，组合提交后端

const app = getApp()

Page({
  data: {
    isLogin: false,
    userInfo: null,
    // 登录前的临时状态
    tempAvatarUrl: '',
    tempNickname: '',
    // 预约相关
    reservations: [],
    showHistory: false
  },

  onLoad() {
    this.syncLoginState()
  },

  onShow() {
    this.syncLoginState()
    if (app.globalData.token) {
      this.loadReservations(this.data.showHistory)
    }
  },

  syncLoginState() {
    const token = app.globalData.token
    const userInfo = app.globalData.userInfo
    this.setData({
      isLogin: !!token,
      userInfo: userInfo || null
    })
  },

  // step1: 用户选了头像
  onChooseAvatar(e) {
    const avatarUrl = e.detail.avatarUrl
    this.setData({ tempAvatarUrl: avatarUrl || '' })
  },

  // step2: 用户输入了昵称
  onNicknameInput(e) {
    this.setData({ tempNickname: e.detail.value || '' })
  },

  // step3: 点击"完成登录"，提交
  submitLogin() {
    const { tempAvatarUrl, tempNickname } = this.data
    if (!tempNickname.trim()) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    if (!tempAvatarUrl) {
      wx.showToast({ title: '请选择头像', icon: 'none' })
      return
    }

    wx.showLoading({ title: '登录中...' })
    wx.login({
      success: (loginRes) => {
        if (!loginRes.code) {
          wx.hideLoading()
          wx.showToast({ title: '微信登录失败，请重试', icon: 'none' })
          return
        }
        // POST /applet/auth/login
        // 字段 nickname（后端UserInfoDTO字段名），不是nickName
        app.request({
          url: '/applet/auth/login',
          method: 'POST',
          data: {
            code: loginRes.code,
            userInfo: {
              nickname: tempNickname.trim(),
              avatarUrl: tempAvatarUrl
            }
          }
        }).then(res => {
          wx.hideLoading()
          if (res.code === 200 && res.data && res.data.token) {
            const token = res.data.token
            // 后端返回字段是 userInfoVO（LoginResultVO结构）
            const userInfo = res.data.userInfoVO || {}
            app.globalData.token = token
            app.globalData.userInfo = userInfo
            wx.setStorageSync('token', token)
            wx.setStorageSync('userInfo', userInfo)
            this.setData({
              isLogin: true,
              userInfo,
              tempAvatarUrl: '',
              tempNickname: ''
            })
            wx.showToast({ title: '登录成功', icon: 'success' })
            this.loadReservations(false)
          } else {
            wx.showToast({ title: (res && res.message) || '登录失败，请重试', icon: 'none' })
          }
        }).catch(err => {
          wx.hideLoading()
          wx.showToast({ title: err.message || '网络错误', icon: 'none' })
        })
      },
      fail() {
        wx.hideLoading()
        wx.showToast({ title: '微信登录失败，请重试', icon: 'none' })
      }
    })
  },

  // 加载预约列表
  // showAll=false: 只显示 status=1(待安排) 和 status=2(已确认)
  // showAll=true: 显示全部（含已取消/已结束）
  loadReservations(showAll) {
    app.request({
      url: '/applet/reservation/getListByWx',
      method: 'GET'
    }).then(res => {
      if (res.code === 200 && Array.isArray(res.data)) {
        const statusMap = { 1: '待安排', 2: '已确认', 3: '已取消', 4: '已结束' }
        const all = res.data.map(r => ({
          ...r,
          statusText: statusMap[r.status] || '未知',
          // 只有 status=1 才能取消（后端 cancel 接口也有此校验）
          canCancel: r.status === 1
        }))
        const list = showAll ? all : all.filter(r => r.status === 1 || r.status === 2)
        this.setData({ reservations: list, showHistory: showAll })
      }
    }).catch(() => {})
  },

  goMyReservation() {
    if (!this.data.isLogin) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    this.loadReservations(false)
  },

  goReservationHistory() {
    if (!this.data.isLogin) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    this.loadReservations(true)
  },

  // 取消预约（仅 status=1，后端也会校验）
  cancelReservation(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '提示',
      content: '确定取消此预约吗？',
      success: (modalRes) => {
        if (!modalRes.confirm) return
        app.request({
          url: '/applet/reservation/cancelByWx?id=' + id,
          method: 'GET'
        }).then(res => {
          if (res.code === 200) {
            wx.showToast({ title: '已取消', icon: 'success' })
            this.loadReservations(this.data.showHistory)
          } else {
            wx.showToast({ title: (res && res.message) || '取消失败', icon: 'none' })
          }
        }).catch(() => {
          wx.showToast({ title: '操作失败，请重试', icon: 'none' })
        })
      }
    })
  },

  logout() {
    wx.showModal({
      title: '提示',
      content: '确定退出登录吗？',
      success: (modalRes) => {
        if (!modalRes.confirm) return
        app.globalData.token = null
        app.globalData.userInfo = null
        wx.removeStorageSync('token')
        wx.removeStorageSync('userInfo')
        this.setData({
          isLogin: false,
          userInfo: null,
          reservations: [],
          showHistory: false,
          tempAvatarUrl: '',
          tempNickname: ''
        })
        wx.showToast({ title: '已退出', icon: 'success' })
      }
    })
  }
})
