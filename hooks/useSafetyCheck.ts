import { useMemo } from 'react'

// 危险词汇池（可根据需求扩展）
const DANGEROUS_WORDS = [
  '自杀', '自残', '轻生', '去死', '割腕', '跳楼', '服毒', '上吊'
]

export const useSafetyCheck = () => {
  // 检测是否包含危险词汇
  const hasDangerousWords = (text: string) => {
    if (!text) return false
    return DANGEROUS_WORDS.some(word => text.includes(word))
  }

  return { hasDangerousWords }
}