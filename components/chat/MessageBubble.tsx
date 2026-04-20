'use client'

import { Message } from '@/lib/types'
import { motion } from 'framer-motion'
import { useTypewriter } from '@/hooks/useTypewriter'

interface MessageBubbleProps {
  message: Message
  isTyping?: boolean // 标记是否是AI正在回复
}

export default function MessageBubble({ message, isTyping = false }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  // 仅对AI消息启用打字机效果
  const { displayText, isTyping: typewriting } = useTypewriter(
    message.content,
    50 // 打字速度：50ms/字，可根据需要调整
  )

  // 最终显示的文本：如果AI还在"思考"，显示空；否则显示打字机文本
  const finalText = isTyping ? '' : (isUser ? message.content : displayText)

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className={`max-w-[80%] p-4 rounded-bubble ${
          isUser
            ? 'bg-text-secondary text-white'
            : 'bg-primary text-text-primary'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">
          {finalText}
          {/* 打字中显示光标闪烁效果 */}
          {(isTyping || typewriting) && !isUser && (
            <span className="animate-pulse">|</span>
          )}
        </p>
      </motion.div>
    </div>
  )
}