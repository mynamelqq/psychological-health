'use client'

import { motion } from 'framer-motion'
import { format } from 'date-fns'

// 修复：定义简易版 cn 函数（替代缺失的 @/lib/utils）
const cn = (...classes: string[]) => {
  return classes.filter(Boolean).join(' ')
}

// 原始类型定义
interface DiaryEntry {
  id: string;
  timestamp: number;
  weather: string;
  location: string;
  messages: Array<{ id: string; content: string; role: 'user' | 'assistant' }>;
}

interface DiarySidebarProps {
  diaryList: DiaryEntry[];
  activeDiaryId: string | null;
  onSelectDiary: (id: string) => void;
  onNewDiary: () => void;
  onDeleteDiary: (id: string) => void;
}

export default function DiarySidebar({
  diaryList,
  activeDiaryId,
  onSelectDiary,
  onNewDiary,
  onDeleteDiary
}: DiarySidebarProps) {
  // 原始日期格式化逻辑
  const formatDiaryDate = (timestamp: number) => {
    return format(new Date(timestamp), 'yyyy-MM-dd HH:mm')
  }

  // 删除确认逻辑
  const handleDeleteConfirm = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const isConfirmed = window.confirm('确定要删除这篇日记吗？删除后无法恢复！');
    if (isConfirmed) {
      onDeleteDiary(id);
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* 原始新建日记按钮 */}
      <button
        onClick={onNewDiary}
        className="mb-4 w-full py-2 px-4 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
      >
        新建日记
      </button>

      {/* 原始日记列表（仅新增删除按钮） */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {diaryList.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            暂无日记，点击新建开始记录
          </div>
        ) : (
          diaryList.map((diary) => (
            <motion.div
              key={diary.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={cn(
                "p-3 rounded-lg cursor-pointer transition-colors flex justify-between items-center group",
                activeDiaryId === diary.id
                  ? "bg-primary/10 border-l-4 border-primary"
                  : "hover:bg-gray-100 dark:hover:bg-[#343A40]"
              )}
              onClick={() => onSelectDiary(diary.id)}
            >
              {/* 原始日记信息 */}
              <div className="flex-1 truncate">
                <div className="font-medium truncate">
                  {formatDiaryDate(diary.timestamp)}
                </div>
                <div className="text-sm text-gray-500 truncate">
                  {diary.weather} | {diary.location}
                </div>
              </div>

              {/* 删除按钮（hover 显示） */}
              <button
                onClick={(e) => handleDeleteConfirm(diary.id, e)}
                className="ml-2 p-1 rounded-full text-gray-400 opacity-0 group-hover:opacity-100 hover:text-red-500 transition-opacity"
                aria-label="删除日记"
              >
                🗑️
              </button>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}