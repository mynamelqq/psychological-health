// 预留：日记管理Hook（可扩展增删改查）
import { DiaryEntry } from "@/lib/types";

export const useDiary = () => {
  // 后续可扩展：本地存储/数据库操作
  const saveDiary = (diary: DiaryEntry) => {
    localStorage.setItem(`diary_${diary.id}`, JSON.stringify(diary));
  };

  const getDiary = (id: string) => {
    const data = localStorage.getItem(`diary_${id}`);
    return data ? JSON.parse(data) as DiaryEntry : null;
  };

  return { saveDiary, getDiary };
};