// pages/signUp/index.js
// 提交预约接口: POST /applet/reservation/launch
// 入参: { startTime:"yyyy-MM-dd HH:mm", rate:整数, remark:"" }
// 门店配置接口: GET /applet/store/config?storeId=xxx （需程序员新增）
const app = getApp()

Page({
  data: {
    storeId: null,
    dateList: [],
    selectedDate: '',
    timeSlots: [],
    selectedTime: '',
    rateOptions: [],
    selectedRate: null,
    remark: '',
    submitting: false,
    configLoaded: false
  },

  onLoad(options) {
    const storeId = options.storeId || app.globalData.storeId || wx.getStorageSync('storeId')
    if (!storeId) {
      wx.showToast({ title: '门店信息缺失，请扫码进入', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 1500)
      return
    }
    this.setData({ storeId })
    this.buildDateList()
    this.loadStoreConfig(storeId)
  },

  buildDateList() {
    const weekNames = ['日', '一', '二', '三', '四', '五', '六']
    const list = []
    const today = new Date()
    for (let i = 0; i < 7; i++) {
      const d = new Date(today)
      d.setDate(today.getDate() + i)
      const month = d.getMonth() + 1
      const day = d.getDate()
      const week = weekNames[d.getDay()]
      const value = d.getFullYear() + '-' +
        String(month).padStart(2, '0') + '-' +
        String(day).padStart(2, '0')
      list.push({
        value,
        week: i === 0 ? '今天' : '周' + week,
        day: String(day),
        month: month + '月'
      })
    }
    this.setData({ dateList: list, selectedDate: list[0].value })
  },

  loadStoreConfig(storeId) {
    wx.showLoading({ title: '加载中...' })
    app.request({
      url: '/applet/store/config?storeId=' + storeId,
      method: 'GET'
    }).then(res => {
      wx.hideLoading()
      this.setData({ configLoaded: true })
      if (res.code === 200 && res.data) {
        const d = res.data
        let timeSlots = []
        let rateOptions = []
        try {
          timeSlots = typeof d.timeSlots === 'string' ? JSON.parse(d.timeSlots) : (d.timeSlots || [])
        } catch (e) { timeSlots = [] }
        try {
          rateOptions = typeof d.rateOptions === 'string' ? JSON.parse(d.rateOptions) : (d.rateOptions || [])
        } catch (e) { rateOptions = [] }
        this.setData({ timeSlots, rateOptions })
      }
    }).catch(() => {
      wx.hideLoading()
      this.setData({ configLoaded: true })
      wx.showModal({
        title: '配置加载失败',
        content: '接口 /applet/store/config 尚未上线，请程序员参照接入说明.md添加',
        showCancel: false
      })
    })
  },

  selectDate(e) { this.setData({ selectedDate: e.currentTarget.dataset.value }) },
  selectTime(e) { this.setData({ selectedTime: e.currentTarget.dataset.value }) },
  selectRate(e) { this.setData({ selectedRate: e.currentTarget.dataset.value }) },
  onRemarkInput(e) { this.setData({ remark: e.detail.value }) },

  submitReservation() {
    const { selectedDate, selectedTime, selectedRate, remark } = this.data

    if (!selectedDate || !selectedTime) {
      wx.showToast({ title: '请选择预约时间', icon: 'none' })
      return
    }
    if (selectedRate === null || selectedRate === undefined) {
      wx.showToast({ title: '请选择倍率', icon: 'none' })
      return
    }
    if (!app.globalData.token) {
      wx.showModal({
        title: '需要登录',
        content: '预约需要先登录',
        success(res) {
          if (res.confirm) wx.switchTab({ url: '/pages/profile/index' })
        }
      })
      return
    }

    this.setData({ submitting: true })

    // startTime 格式："yyyy-MM-dd HH:mm"，匹配后端 @JsonFormat
    const startTime = selectedDate + ' ' + selectedTime

    app.request({
      url: '/applet/reservation/launch',
      method: 'POST',
      data: {
        startTime: startTime,
        rate: parseInt(selectedRate, 10),
        remark: remark || ''
      }
    }).then(res => {
      this.setData({ submitting: false })
      if (res.code === 200) {
        wx.showToast({ title: '预约成功！', icon: 'success' })
        setTimeout(() => wx.navigateBack(), 1500)
      } else {
        wx.showToast({ title: (res && res.message) || '预约失败', icon: 'none' })
      }
    }).catch(err => {
      this.setData({ submitting: false })
      wx.showToast({ title: err.message || '网络错误', icon: 'none' })
    })
  }
})
