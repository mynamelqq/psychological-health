'use client'

import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'

// 匹配你原始的类型定义
interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: number;
}

interface DiaryEntry {
  id: string;
  timestamp: number;
  weather: string;
  location: string;
  messages: Message[];
}

interface ChatWindowProps {
  diary: DiaryEntry;
  onUpdateMessages: (id: string, messages: Message[]) => void;
}

export default function ChatWindow({ diary, onUpdateMessages }: ChatWindowProps) {
  const [inputValue, setInputValue] = useState('')
  const [messages, setMessages] = useState<Message[]>(diary.messages)
  
  // 核心：创建滚动容器的引用（关键修复）
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  
  // 修复1：切换日记时重置消息并恢复滚动功能
  useEffect(() => {
    setMessages(diary.messages)
    // 切换日记后重置滚动位置（可选：滚动到底部）
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
    }
  }, [diary])

  // 修复2：发送消息后自动滚动到底部，同时保留上滑能力
  useEffect(() => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current
      // 确保滚动容器高度正确，且滚动条可用
      container.style.overflowY = 'auto'
      container.style.flex = '1'
      // 发送消息后滚动到底部（不影响上滑操作）
      container.scrollTop = container.scrollHeight
    }
  }, [messages])

  // 发送消息逻辑
  const handleSendMessage = () => {
    if (!inputValue.trim()) return
    
    const newMessage: Message = {
      id: Date.now().toString(),
      content: inputValue,
      role: 'user',
      timestamp: Date.now()
    }
    
    const updatedMessages = [...messages, newMessage]
    setMessages(updatedMessages)
    onUpdateMessages(diary.id, updatedMessages)
    setInputValue('')
    
    // 模拟AI回复（仅示例）
    setTimeout(() => {
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: `我感受到了你此刻的心情，关于「${inputValue}」，我想对你说：你的感受非常真实且珍贵，不要压抑自己的情绪，学会和自己的感受和平相处是很重要的一步。`,
        role: 'assistant',
        timestamp: Date.now()
      }
      const finalMessages = [...updatedMessages, aiMessage]
      setMessages(finalMessages)
      onUpdateMessages(diary.id, finalMessages)
    }, 800)
  }

  // 修复3：确保滚动容器的样式正确（关键）
  return (
    <div className="flex flex-col h-full w-full">
      {/* 聊天消息区域 - 核心滚动容器修复 */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto p-4 space-y-4"
        style={{
          height: '100%', // 强制高度占满父容器
          overflowY: 'auto', // 确保垂直滚动可用
          scrollBehavior: 'smooth' // 平滑滚动
        }}
      >
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className={`max-w-[80%] px-4 py-3 rounded-lg ${
              msg.role === 'user'
                ? 'ml-auto bg-primary text-white rounded-tr-none'
                : 'mr-auto bg-gray-100 dark:bg-gray-800 rounded-tl-none'
            }`}
          >
            <p className="whitespace-pre-wrap">{msg.content}</p>
            <p className="text-xs mt-1 opacity-70">
              {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </motion.div>
        ))}
      </div>

      {/* 输入框区域 */}
      <div className="p-4 border-t border-gray-200 dark:border-gray-700">
        <div className="flex gap-2 items-end">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="输入你想倾诉的内容.."
            className="flex-1 p-3 border rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 min-h-[60px]"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSendMessage()
              }
            }}
          />
          <button
            onClick={handleSendMessage}
            disabled={!inputValue.trim()}
            className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            发送
          </button>
        </div>
      </div>
    </div>
  )
}