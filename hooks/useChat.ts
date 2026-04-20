// 预留：聊天逻辑Hook（可扩展消息发送/接收逻辑）
export const useChat = () => {
  // 后续可扩展：真实API调用、消息缓存、错误处理等
  return {
    sendMessage: async (content: string) => {
      // 模拟返回
      return {
        id: Math.random().toString(36).slice(2, 10),
        content,
        role: 'user' as const,
        timestamp: Date.now()
      }
    }
  }
}