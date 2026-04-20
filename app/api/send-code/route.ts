import { sendVerifyCode } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { phone } = await req.json();
    if (!phone) {
      return NextResponse.json(
        { success: false, message: '手机号不能为空' },
        { status: 400 }
      );
    }

    const result = await sendVerifyCode(phone);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { success: false, message: '发送失败' },
      { status: 500 }
    );
  }
}