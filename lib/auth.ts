import { getServerSession, type NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      phone: string;
    };
  }
}

interface DbUser {
  id: number;
  email: string | null;
  phone: string | null;
  password: string;
  name: string | null;
}

let db: any = null;

async function getDb() {
  if (!db) {
    db = await open({
      filename: path.join(process.cwd(), 'soul-diary.db'),
      driver: sqlite3.Database,
    });
  }
  return db;
}

async function verifyEmailPassword(email: string, password: string) {
  const db = await getDb();
  const user = (await db.get('SELECT * FROM users WHERE email = ?', email)) as DbUser | undefined;
  if (!user) return null;
  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return null;
  const { password: _, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

async function verifyPhonePassword(phone: string, password: string) {
  const db = await getDb();
  const user = (await db.get('SELECT * FROM users WHERE phone = ?', phone)) as DbUser | undefined;
  if (!user) return null;
  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return null;
  const { password: _, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: '邮箱', type: 'text' },
        password: { label: '密码', type: 'password' },
        phone: { label: '手机号', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials) return null;

        if (credentials.email) {
          const user = await verifyEmailPassword(credentials.email, credentials.password);
          if (!user) return null;
          return {
            id: String(user.id),
            name: user.name || user.email?.split('@')[0] || '智绘用户',
            email: user.email || '',
            phone: user.phone || '',
          };
        }

        if (credentials.phone) {
          const user = await verifyPhonePassword(credentials.phone, credentials.password);
          if (!user) return null;
          return {
            id: String(user.id),
            name: user.name || `用户${credentials.phone.slice(-4)}`,
            email: user.email || `${credentials.phone}@phone.com`,
            phone: user.phone || '',
          };
        }

        return null;
      },
    }),
  ],
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET || 'your-secret-key-here',
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.phone = (user as { phone?: string }).phone;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: String(token.id || ''),
        name: String(token.name || ''),
        email: String(token.email || ''),
        phone: String(token.phone || ''),
      };
      return session;
    },
  },
};

export const auth = () => getServerSession(authOptions);

export const sendVerifyCode = async (phone: string) => {
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    return { success: false, message: '手机号格式错误' };
  }
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  console.log(`【验证码】${phone} 的验证码是：${code}`);
  return { success: true, message: '验证码发送成功' };
};
