import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { smallJoyOperations, type SmallJoyPeriod, type SmallJoySource } from '@/lib/db';

const getUserIdFromRequest = async (request: NextRequest): Promise<number | null> => {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const userId = Number(token?.id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const isPeriod = (value: string | null): value is SmallJoyPeriod =>
  value === 'today' || value === 'week' || value === 'month';

const isSource = (value: unknown): value is SmallJoySource =>
  value === 'manual' || value === 'system_recommended';

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const period = isPeriod(request.nextUrl.searchParams.get('period'))
      ? (request.nextUrl.searchParams.get('period') as SmallJoyPeriod)
      : 'today';

    return NextResponse.json({
      success: true,
      data: {
        period,
        items: smallJoyOperations.listByUserId(userId, period),
        recommended: smallJoyOperations.shouldRecommendByNightScores(userId),
        latest: smallJoyOperations.findLatestByUserId(userId) ?? null,
      },
    });
  } catch (error) {
    console.error('获取小确幸失败:', error);
    return NextResponse.json({ success: false, message: '获取小确幸失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const source: SmallJoySource = isSource(body.source) ? body.source : 'manual';

    if (!content) {
      return NextResponse.json({ success: false, message: '内容不能为空' }, { status: 400 });
    }

    const item = smallJoyOperations.create({
      user_id: userId,
      content,
      source,
    });

    return NextResponse.json({
      success: true,
      data: {
        item: item ?? null,
        recommended: smallJoyOperations.shouldRecommendByNightScores(userId),
        latest: smallJoyOperations.findLatestByUserId(userId) ?? null,
      },
    });
  } catch (error) {
    console.error('创建小确幸失败:', error);
    return NextResponse.json({ success: false, message: '创建小确幸失败' }, { status: 500 });
  }
}
