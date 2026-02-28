// pages/chat/index.js
//
// ══════════════════════════════════════════════════════
// 核心规则（基于后端 ChatHandshakeInterceptor.java 源码）
//
// WS路径: wss://31apple.com/ws/chat/{storeId}/{roomId}
//
// ⚠️ 普通用户【必须不带token】连接
//   - 不带token → 拦截器放行 → senderType=1 ✅
//   - 带了token → 拦截器校验管理员 → 普通用户直接拒绝 ❌
//
// roomId来源: /applet/store/config 返回的 defaultRoomId
//   (需程序员在该接口查第一个可用room并返回)
//
// 发送格式: { "message": "内容" }
// 接收格式: { messageId, senderId, senderType, message, timestamp }
//   senderType=1 用户, senderType=2 客服
//
// isSelf说明:
//   服务端broadcastMessage排除发送者自己，所以广播来的都是对方的消息。
//   自己的消息只靠发送成功后乐观追加(isSelf=true)。
//   历史消息中 senderType=1 显示在右边(用户侧)，senderType=2 显示在左边(客服侧)。
// ══════════════════════════════════════════════════════

const app = getApp()

Page({
  data: {
    storeId: null,
    roomId: null,
    userInfo: null,
    messages: [],
    inputText: '',
    scrollId: 'msg-bottom',
    wsConnected: false,
    loading: true,      // 正在获取roomId阶段
    noStoreTip: false,  // 未扫码无storeId
    noRoomTip: false    // store/config未返回defaultRoomId
  },

  onLoad() {
    // 实例属性挂在this上，不放data（避免setData尝试序列化socket对象）
    this._socketTask = null
    this._connecting = false

    const storeId = app.globalData.storeId || wx.getStorageSync('storeId')
    this.setData({ userInfo: app.globalData.userInfo || null })

    if (!storeId) {
      this.setData({ loading: false, noStoreTip: true })
      return
    }
    this.setData({ storeId })
    this.loadRoomAndConnect(storeId)
  },

  onShow() {
    const storeId = app.globalData.storeId || wx.getStorageSync('storeId')
    if (!storeId) {
      this.setData({ loading: false, noStoreTip: true })
      return
    }

    // storeId可能在其他页面扫码后更新
    if (storeId !== this.data.storeId) {
      this.setData({ storeId, noStoreTip: false })
    } else {
      this.setData({ noStoreTip: false })
    }

    const { roomId, wsConnected } = this.data
    if (roomId && !wsConnected && !this._connecting) {
      // 有roomId但WS断了（比如网络切换），重连
      this.connectWS(storeId, roomId)
    } else if (!roomId && !this.data.loading) {
      // 还没有roomId，重新获取
      this.loadRoomAndConnect(storeId)
    }
  },

  // ⚠️ 不在onHide断开！tabBar切换触发onHide，断开再重连体验极差
  // 只在页面销毁时断开
  onUnload() {
    this.disconnectWS()
  },

  // 从 /applet/store/config 获取 defaultRoomId，成功后建WS连接
  loadRoomAndConnect(storeId) {
    this.setData({ loading: true, noRoomTip: false })
    app.request({
      url: '/applet/store/config?storeId=' + storeId,
      method: 'GET'
    }).then(res => {
      if (res.code === 200 && res.data && res.data.defaultRoomId) {
        const roomId = res.data.defaultRoomId
        // 同步更新userInfo（可能登录态在其他页面变化了）
        this.setData({
          roomId,
          loading: false,
          noRoomTip: false,
          userInfo: app.globalData.userInfo || null
        })
        this.connectWS(storeId, roomId)
      } else {
        this.setData({ loading: false, noRoomTip: true })
      }
    }).catch(() => {
      this.setData({ loading: false, noRoomTip: true })
    })
  },

  // 建立WebSocket连接
  // ⚠️ 不带token：带了会因非管理员被后端拦截器拒绝
  connectWS(storeId, roomId) {
    if (this._connecting || this._socketTask) return // 防重复连接

    this._connecting = true
    const wsUrl = 'wss://31apple.com/ws/chat/' + storeId + '/' + roomId
    const task = wx.connectSocket({ url: wsUrl })
    this._socketTask = task

    task.onOpen(() => {
      this._connecting = false
      this.setData({ wsConnected: true })
    })

    task.onMessage((evt) => {
      try {
        const data = JSON.parse(evt.data)
        this.handleWSMessage(data)
      } catch (e) {}
    })

    task.onClose(() => {
      this._connecting = false
      this._socketTask = null
      this.setData({ wsConnected: false })
    })

    task.onError(() => {
      this._connecting = false
      this._socketTask = null
      this.setData({ wsConnected: false })
      wx.showToast({ title: '聊天连接失败，请检查网络', icon: 'none' })
    })
  },

  handleWSMessage(data) {
    const msgs = this.data.messages

    // 批量历史消息 (type="history")
    if (data.type === 'history' && Array.isArray(data.messages)) {
      const history = data.messages.map((m, idx) => ({
        id: m.id || m.messageId || ('h_' + idx),
        content: m.message,
        isSelf: m.senderType === 1,   // 历史消息：用户发的在右边
        isService: m.senderType === 2  // 客服发的在左边
      }))
      this.setData({ messages: history, scrollId: 'msg-bottom' })
      return
    }

    // 广播来的单条新消息
    // 服务端broadcastMessage已排除发送者自己，收到的一定是对方发的
    if (data.message) {
      const newMsg = {
        id: data.messageId || Date.now(),
        content: data.message,
        isSelf: false,                    // 广播来的不是自己发的
        isService: data.senderType === 2  // 客服=true，用户=false
      }
      this.setData({
        messages: [...msgs, newMsg],
        scrollId: 'msg-bottom'
      })
    }
  },

  disconnectWS() {
    if (this._socketTask) {
      try { this._socketTask.close({}) } catch (e) {}
      this._socketTask = null
    }
    this._connecting = false
    this.setData({ wsConnected: false })
  },

  onInput(e) {
    this.setData({ inputText: e.detail.value })
  },

  sendMessage() {
    const text = this.data.inputText.trim()
    if (!text) return

    if (!this._socketTask || !this.data.wsConnected) {
      wx.showToast({ title: '聊天未连接，请稍候', icon: 'none' })
      return
    }

    // 先清空输入框
    this.setData({ inputText: '' })

    this._socketTask.send({
      data: JSON.stringify({ message: text }),
      success: () => {
        // 发送成功后乐观追加到右侧（自己发的）
        const newMsg = {
          id: Date.now(),
          content: text,
          isSelf: true,
          isService: false
        }
        this.setData({
          messages: [...this.data.messages, newMsg],
          scrollId: 'msg-bottom'
        })
      },
      fail: () => {
        // 发送失败，把文字还回输入框
        this.setData({ inputText: text })
        wx.showToast({ title: '发送失败，请重试', icon: 'none' })
      }
    })
  }
})
