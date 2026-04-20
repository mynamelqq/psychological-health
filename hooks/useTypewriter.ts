import { useState, useEffect } from 'react'

/**
 * 打字机效果 Hook
 * @param text 要展示的完整文本
 * @param speed 打字速度（毫秒/字），默认50ms
 * @returns 逐字生成的文本、是否正在打字
 */
export const useTypewriter = (text: string, speed = 50) => {
  const [displayText, setDisplayText] = useState('')
  const [isTyping, setIsTyping] = useState(true)

  useEffect(() => {
    // 重置文本
    setDisplayText('')
    setIsTyping(true)

    // 逐字添加文本
    let index = 0
    const timer = setInterval(() => {
      if (index < text.length) {
        setDisplayText(prev => prev + text.charAt(index))
        index++
      } else {
        clearInterval(timer)
        setIsTyping(false)
      }
    }, speed)

    // 清除定时器
    return () => clearInterval(timer)
  }, [text, speed])

  return { displayText, isTyping }
}