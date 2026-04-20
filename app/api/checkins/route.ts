import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import {
  checkinLogOperations,
  checkinPreferenceOperations,
  diaryOperations,
  smallJoyOperations,
  type CheckinKind,
} from '@/lib/db';

const getUserIdFromRequest = async (request: NextRequest): Promise<number | null> => {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const userId = Number(token?.id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const isCheckinKind = (value: unknown): value is CheckinKind => value === 'morning' || value === 'night';

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const preference = checkinLogOperations.refreshStatus(userId, new Date());
    const activeCheckin = checkinLogOperations.findActiveByUserId(userId, new Date()) ?? null;
    const logs = checkinLogOperations.listLatestByUserId(userId, 10);

    return NextResponse.json({
      success: true,
      data: {
        preference,
        activeCheckin,
        logs,
        recommendSmallJoy: smallJoyOperations.shouldRecommendByNightScores(userId),
      },
    });
  } catch (error) {
    console.error('获取打卡状态失败:', error);
    return NextResponse.json({ success: false, message: '获取打卡状态失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'update_preferences') {
      const updates: Record<string, number | string | null> = {};

      if (typeof body.morning_enabled === 'boolean') {
        updates.morning_enabled = body.morning_enabled ? 1 : 0;
        if (body.morning_enabled) {
          updates.morning_mode = 'active';
          updates.morning_next_prompt_date = null;
        }
      }

      if (typeof body.night_enabled === 'boolean') {
        updates.night_enabled = body.night_enabled ? 1 : 0;
        if (body.night_enabled) {
          updates.night_mode = 'active';
          updates.night_next_prompt_date = null;
        }
      }

      const preference = checkinPreferenceOperations.updateByUserId(userId, updates);
      return NextResponse.json({ success: true, data: { preference } });
    }

    if (action === 'decline') {
      if (!isCheckinKind(body.kind)) {
        return NextResponse.json({ success: false, message: '无效的打卡类型' }, { status: 400 });
      }

      const preference = checkinLogOperations.decline(userId, body.kind);
      const activeCheckin = checkinLogOperations.findActiveByUserId(userId, new Date()) ?? null;

      return NextResponse.json({
        success: true,
        data: {
          preference,
          activeCheckin,
          logs: checkinLogOperations.listLatestByUserId(userId, 10),
          recommendSmallJoy: smallJoyOperations.shouldRecommendByNightScores(userId),
        },
      });
    }

    if (action === 'test_prompt') {
      if (!isCheckinKind(body.kind)) {
        return NextResponse.json({ success: false, message: '无效的打卡类型' }, { status: 400 });
      }

      const forcedCheckin = checkinLogOperations.createTestPrompt(userId, body.kind, new Date()) ?? null;

      return NextResponse.json({
        success: true,
        data: {
          preference: checkinPreferenceOperations.getByUserId(userId),
          activeCheckin: checkinLogOperations.findActiveByUserId(userId, new Date()) ?? null,
          forcedCheckin,
          logs: checkinLogOperations.listLatestByUserId(userId, 10),
          recommendSmallJoy: smallJoyOperations.shouldRecommendByNightScores(userId),
        },
      });
    }

    if (action === 'submit') {
      if (!isCheckinKind(body.kind)) {
        return NextResponse.json({ success: false, message: '无效的打卡类型' }, { status: 400 });
      }

      const score = Number(body.score);
      if (!Number.isInteger(score) || score < 1 || score > 5) {
        return NextResponse.json({ success: false, message: '评分范围必须是 1-5' }, { status: 400 });
      }

      if (body.kind === 'night' && typeof body.eventType !== 'string') {
        return NextResponse.json({ success: false, message: '晚间打卡需要事件类型' }, { status: 400 });
      }

      const diaryId = typeof body.diaryId === 'string' ? body.diaryId : '';
      const diary = diaryId ? diaryOperations.findById(diaryId, userId) : undefined;
      if (!diary) {
        return NextResponse.json({ success: false, message: '当前会话不存在' }, { status: 400 });
      }

      const result = checkinLogOperations.submit({
        userId,
        diaryId: diary.id,
        kind: body.kind,
        score,
        eventType: typeof body.eventType === 'string' ? body.eventType : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
      });

      return NextResponse.json({
        success: true,
        data: {
          preference: result.preference,
          activeCheckin: checkinLogOperations.findActiveByUserId(userId, new Date()) ?? null,
          latest: result.log ?? null,
          logs: checkinLogOperations.listLatestByUserId(userId, 10),
          recommendSmallJoy: smallJoyOperations.shouldRecommendByNightScores(userId),
        },
      });
    }

    return NextResponse.json({ success: false, message: '不支持的操作' }, { status: 400 });
  } catch (error) {
    console.error('处理打卡请求失败:', error);
    return NextResponse.json({ success: false, message: '处理打卡请求失败' }, { status: 500 });
  }
}
