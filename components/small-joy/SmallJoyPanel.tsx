'use client';

import { useEffect, useState } from 'react';

type SmallJoyPeriod = 'today' | 'week' | 'month';
type SmallJoySource = 'manual' | 'system_recommended';

interface SmallJoy {
  id: number;
  content: string;
  source: SmallJoySource;
  created_at: string;
}

const periodOptions: Array<{ id: SmallJoyPeriod; label: string }> = [
  { id: 'today', label: '今日' },
  { id: 'week', label: '本周' },
  { id: 'month', label: '本月' },
];

export default function SmallJoyPanel() {
  const [period, setPeriod] = useState<SmallJoyPeriod>('today');
  const [items, setItems] = useState<SmallJoy[]>([]);
  const [content, setContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [recommended, setRecommended] = useState(false);

  const loadItems = async (nextPeriod: SmallJoyPeriod) => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/small-joys?period=${nextPeriod}`, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('获取小确幸失败');
      }
      const result = await response.json();
      setItems(Array.isArray(result.data?.items) ? result.data.items : []);
      setRecommended(Boolean(result.data?.recommended));
    } catch (error) {
      console.error('获取小确幸失败:', error);
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadItems(period);
  }, [period]);

  const handleSubmit = async (source: SmallJoySource) => {
    if (!content.trim()) return;

    setIsSaving(true);
    try {
      const response = await fetch('/api/small-joys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          source,
        }),
      });

      if (!response.ok) {
        throw new Error('记录小确幸失败');
      }

      setContent('');
      await loadItems(period);
    } catch (error) {
      console.error('记录小确幸失败:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="rounded-[28px] border border-[#ecdccf] bg-white px-6 py-6 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#7f6758]">系统小确幸</h2>
          <p className="mt-2 text-sm leading-7 text-[#8e796b]">
            可以主动记，也可以在状态低落时顺手留下一件没那么糟的小事。
          </p>
        </div>
        {recommended && (
          <div className="rounded-full bg-[#fff4e8] px-4 py-2 text-xs text-[#9a6f46]">
            最近连续两次晚安评分偏低，系统建议你试着记一件小确幸。
          </div>
        )}
      </div>

      <div className="mt-5 rounded-[24px] border border-[#f0e1d5] bg-[#fffaf5] p-4">
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="今天有没有一件很小但还不错的事？比如晒到太阳、喝到热水、按时吃了一顿饭。"
          className="min-h-[96px] w-full rounded-2xl border border-[#ead8ca] bg-white px-4 py-3 text-sm text-[#6a5448] outline-none placeholder:text-[#b29584]"
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            onClick={() => { void handleSubmit('manual'); }}
            disabled={isSaving}
            className="rounded-full bg-[#9a7b69] px-4 py-2 text-sm font-medium text-white"
          >
            {isSaving ? '记录中...' : '记下这件小事'}
          </button>
          {recommended && (
            <button
              onClick={() => { void handleSubmit('system_recommended'); }}
              disabled={isSaving}
              className="rounded-full border border-[#ddc8b8] px-4 py-2 text-sm text-[#866b5d]"
            >
              按系统推荐记录
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {periodOptions.map((option) => (
          <button
            key={option.id}
            onClick={() => setPeriod(option.id)}
            className={`rounded-full px-4 py-2 text-sm ${
              period === option.id ? 'bg-[#f0e1d5] text-[#7b6254]' : 'bg-[#faf3eb] text-[#9a8375]'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {isLoading ? (
          <div className="rounded-2xl bg-[#faf3eb] px-4 py-4 text-sm text-[#8b7467]">加载中...</div>
        ) : items.length > 0 ? (
          items.map((item) => (
            <article key={item.id} className="rounded-2xl bg-[#faf3eb] px-4 py-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-[#765f52]">{item.source === 'system_recommended' ? '系统推荐记录' : '主动记录'}</span>
                <span className="text-xs text-[#aa8e7e]">{new Date(item.created_at).toLocaleString('zh-CN')}</span>
              </div>
              <p className="mt-2 leading-7 text-[#856e61]">{item.content}</p>
            </article>
          ))
        ) : (
          <div className="rounded-2xl bg-[#faf3eb] px-4 py-4 text-sm leading-7 text-[#8b7467]">
            这段时间还没有小确幸记录。可以先从一件很小的事开始，比如今天有好好吃饭，或者看见了一点阳光。
          </div>
        )}
      </div>
    </section>
  );
}
