import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { senseLogOperations, supportActionCardOperations, userStateOperations } from '@/lib/db';
import { buildHomeCards } from '@/lib/mental-support';
import SmallJoyPanel from '@/components/small-joy/SmallJoyPanel';

const toneClassMap = {
  calm: 'border-[#d7e6d5] bg-[#f4fbf2] text-[#4d6a4f]',
  caution: 'border-[#f3c8c8] bg-[#fff4f4] text-[#875151]',
  support: 'border-[#c9dcf5] bg-[#f1f7ff] text-[#4b6488]',
};

export default async function Home() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = Number(session.user.id);
  const userState = userStateOperations.findByUserId(userId);
  const recentSenseLogs = senseLogOperations.findLatestByUserId(userId, 3);
  const latestActionCard = recentSenseLogs.length > 0
    ? supportActionCardOperations.findLatestByUserAndDiary(userId, recentSenseLogs[0].diary_id)
    : undefined;
  const cards = buildHomeCards(userState, recentSenseLogs);

  return (
    <main className="min-h-screen bg-[#fff9f0] px-6 py-10 text-[#5f5148]">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <section className="rounded-[32px] border border-[#ecdccf] bg-white px-8 py-8 shadow-sm">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.28em] text-[#b39b89]">Soul Diary</p>
              <h1 className="mt-3 text-3xl font-semibold text-[#7f6758]">
                {session.user.name || '欢迎回来'}，今天先照看自己的状态
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-[#8e796b]">
                首页卡片反映的是聚合后的近期状态，不是某一句话的即时波动。聊天里感知到的 turn-level 情绪，会先写入日志，再慢慢更新成更稳定的用户状态。
              </p>
            </div>
            <div className="flex gap-3">
              <Link
                href="/chat"
                className="rounded-full bg-[#9a7b69] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#87695c]"
              >
                进入聊天
              </Link>
              <Link
                href="/login"
                className="rounded-full border border-[#e3d3c4] px-5 py-3 text-sm font-medium text-[#8b7467] transition-colors hover:bg-[#faf2ea]"
              >
                切换账号
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-5 md:grid-cols-3">
          {cards.map((card) => (
            <article
              key={card.id}
              className={`rounded-[28px] border px-6 py-6 shadow-sm ${toneClassMap[card.tone]}`}
            >
              <h2 className="text-lg font-semibold">{card.title}</h2>
              <p className="mt-3 text-sm leading-7">{card.body}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-5 md:grid-cols-2">
          <article className="rounded-[28px] border border-[#ecdccf] bg-white px-6 py-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#7f6758]">聚合状态</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-[#faf3eb] px-4 py-3">
                <div className="text-xs text-[#b09583]">当前情绪</div>
                <div className="mt-1 font-medium">{userState?.current_mood || 'stable'}</div>
              </div>
              <div className="rounded-2xl bg-[#faf3eb] px-4 py-3">
                <div className="text-xs text-[#b09583]">风险等级</div>
                <div className="mt-1 font-medium">{userState?.risk_level || 'low'}</div>
              </div>
              <div className="rounded-2xl bg-[#faf3eb] px-4 py-3">
                <div className="text-xs text-[#b09583]">趋势</div>
                <div className="mt-1 font-medium">{userState?.trend || 'steady'}</div>
              </div>
              <div className="rounded-2xl bg-[#faf3eb] px-4 py-3">
                <div className="text-xs text-[#b09583]">最近干预</div>
                <div className="mt-1 font-medium">{userState?.last_intervention || 'none'}</div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-[#fff9f0] px-4 py-4 text-sm leading-7 text-[#866d60]">
              主要压力源：{userState?.stressors?.length ? userState.stressors.join('、') : '当前没有明显聚合压力源'}
            </div>
            <div className="mt-5 rounded-[24px] border border-[#d6e5ff] bg-[#f6faff] px-5 py-5">
              <div className="text-lg font-semibold text-[#58729a]">当前行动卡</div>
              {latestActionCard ? (
                <div className="mt-4">
                  <div className="text-base font-semibold text-[#496188]">{latestActionCard.title}</div>
                  <p className="mt-2 text-sm leading-7 text-[#5f7390]">{latestActionCard.summary}</p>
                  <ol className="mt-4 space-y-2 text-sm text-[#536b89]">
                    {latestActionCard.steps.map((step, index) => (
                      <li key={`${latestActionCard.id}-${index}`} className="flex gap-2">
                        <span className="font-semibold">{index + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p className="mt-3 text-sm leading-7 text-[#7a8ea7]">
                  还没有支持模式沉淀下来的行动卡。进入聊天页切到“支持模式”，让系统帮你整理一张可执行卡片。
                </p>
              )}
            </div>
          </article>

          <article className="rounded-[28px] border border-[#ecdccf] bg-white px-6 py-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#7f6758]">最近几次感知</h2>
            <div className="mt-4 space-y-3">
              {recentSenseLogs.length > 0 ? recentSenseLogs.map((log) => (
                <div key={log.id} className="rounded-2xl bg-[#faf3eb] px-4 py-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{log.mood}</span>
                    <span className="text-xs text-[#aa8e7e]">{log.risk_level} / {log.trend}</span>
                  </div>
                  <p className="mt-2 leading-6 text-[#856e61]">{log.reason}</p>
                </div>
              )) : (
                <div className="rounded-2xl bg-[#faf3eb] px-4 py-4 text-sm text-[#8b7467]">
                  还没有感知记录。去聊天页说几句话后，这里会开始出现 turn-level 分析结果。
                </div>
              )}
            </div>
          </article>
        </section>

        <SmallJoyPanel />
      </div>
    </main>
  );
}
