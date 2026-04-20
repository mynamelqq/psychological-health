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

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const diary = diaryOperations.findById(params.id, userId);

    if (!diary) {
      return NextResponse.json(
        { success: false, message: '日记不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: diary });
  } catch (error) {
    console.error('获取日记失败:', error);
    return NextResponse.json(
      { success: false, message: '获取日记失败' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const diary = diaryOperations.update(params.id, userId, {
      timestamp: typeof body.timestamp === 'number' ? body.timestamp : undefined,
      weather: typeof body.weather === 'string' ? body.weather : undefined,
      location: typeof body.location === 'string' ? body.location : undefined,
      messages: Array.isArray(body.messages) ? (body.messages as DiaryMessage[]) : undefined,
    });

    if (!diary) {
      return NextResponse.json(
        { success: false, message: '日记不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: diary });
  } catch (error) {
    console.error('更新日记失败:', error);
    return NextResponse.json(
      { success: false, message: '更新日记失败' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ message: '未登录' }, { status: 401 });
    }

    const deleted = diaryOperations.delete(params.id, userId);

    if (!deleted) {
      return NextResponse.json(
        { success: false, message: '日记不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: '日记删除成功',
    });
  } catch (error) {
    console.error('删除日记失败:', error);
    return NextResponse.json(
      { success: false, message: '删除失败，请重试' },
      { status: 500 }
    );
  }
}
