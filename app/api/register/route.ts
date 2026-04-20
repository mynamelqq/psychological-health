// app/api/register/route.ts
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';

let db: any = null;

async function getDb() {
  if (!db) {
    db = await open({
      filename: path.join(process.cwd(), 'soul-diary.db'),
      driver: sqlite3.Database
    });
    
    // 创建用户表
    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE,
        phone TEXT UNIQUE,
        password TEXT NOT NULL,
        name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('数据库初始化完成');
  }
  return db;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, phone, password, name, type } = body;

    // 验证密码
    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: '密码长度至少为6位' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // 邮箱注册
    if (type === 'email') {
      if (!email) {
        return NextResponse.json(
          { error: '请提供邮箱地址' },
          { status: 400 }
        );
      }
      
      // 检查邮箱是否已存在
      const existingUser = await db.get('SELECT * FROM users WHERE email = ?', email);
      if (existingUser) {
        return NextResponse.json(
          { error: '该邮箱已被注册' },
          { status: 400 }
        );
      }

      // 加密密码并创建用户
      const hashedPassword = await bcrypt.hash(password, 10);
      const userName = name || email.split('@')[0];
      const result = await db.run(
        'INSERT INTO users (email, phone, password, name) VALUES (?, ?, ?, ?)',
        email,
        null,
        hashedPassword,
        userName
      );

      return NextResponse.json(
        { 
          success: true, 
          message: '注册成功',
          user: { 
            id: result.lastID, 
            email: email, 
            name: userName 
          }
        },
        { status: 201 }
      );
      
    // 手机号注册
    } else if (type === 'phone') {
      if (!phone) {
        return NextResponse.json(
          { error: '请提供手机号码' },
          { status: 400 }
        );
      }
      
      // 检查手机号是否已存在
      const existingUser = await db.get('SELECT * FROM users WHERE phone = ?', phone);
      if (existingUser) {
        return NextResponse.json(
          { error: '该手机号已被注册' },
          { status: 400 }
        );
      }

      // 加密密码并创建用户
      const hashedPassword = await bcrypt.hash(password, 10);
      const userName = name || `用户${phone.slice(-4)}`;
      const result = await db.run(
        'INSERT INTO users (email, phone, password, name) VALUES (?, ?, ?, ?)',
        null,
        phone,
        hashedPassword,
        userName
      );

      return NextResponse.json(
        { 
          success: true, 
          message: '注册成功',
          user: { 
            id: result.lastID, 
            phone: phone, 
            name: userName 
          }
        },
        { status: 201 }
      );
      
    } else {
      return NextResponse.json(
        { error: '请提供有效的注册类型' },
        { status: 400 }
      );
    }
    
  } catch (error) {
    console.error('注册错误:', error);
    return NextResponse.json(
      { error: '注册失败，请稍后重试' },
      { status: 500 }
    );
  }
}