import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { diaryOperations, DiaryMessage } from '@/lib/db';

const getUserIdFromRequest = async (request: NextRequest): Promise<number | null> => {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const userId = Number(token?.id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const diaries = diaryOperations.findAllByUserId(userId);
    return NextResponse.json({ success: true, data: diaries });
  } catch (error) {
    console.error('获取日记列表失败:', error);
    return NextResponse.json(
      { success: false, message: '获取日记列表失败' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const diaryId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : Date.now().toString();
    const timestamp = typeof body.timestamp === 'number' ? body.timestamp : Date.now();
    const weather = typeof body.weather === 'string' ? body.weather : '';
    const location = typeof body.location === 'string' ? body.location : '';
    const messages = Array.isArray(body.messages) ? (body.messages as DiaryMessage[]) : [];

    const diary = diaryOperations.create({
      id: diaryId,
      userId,
      timestamp,
      weather,
      location,
      messages,
    });

    return NextResponse.json({ success: true, data: diary }, { status: 201 });
  } catch (error) {
    console.error('创建日记失败:', error);
    return NextResponse.json(
      { success: false, message: '创建日记失败' },
      { status: 500 }
    );
  }
}
