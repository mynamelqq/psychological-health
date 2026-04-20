// lib/db.ts
import Database from 'better-sqlite3';
import path from 'path';
import bcrypt from 'bcryptjs';

const dbPath = path.join(process.cwd(), 'soul-diary.db');
const db = new Database(dbPath);

// 用户类型定义
export interface User {
  id: number;
  email: string | null;
  phone: string | null;
  password: string;
  name: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiaryMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: number;
  type?: 'text' | 'image' | 'file';
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}

export interface Diary {
  id: string;
  user_id: number;
  timestamp: number;
  weather: string;
  location: string;
  messages: DiaryMessage[];
  summary: string | null;
  created_at: string;
  updated_at: string;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export interface UserState {
  user_id: number;
  current_mood: string;
  risk_level: RiskLevel;
  stressors: string[];
  trend: string;
  last_intervention: string | null;
  updated_at: string;
}

export interface SenseLog {
  id: number;
  user_id: number;
  diary_id: string;
  mood: string;
  risk_level: RiskLevel;
  stressors: string[];
  trend: string;
  reason: string;
  source_type?: 'chat' | 'morning' | 'night';
  score?: number | null;
  event_type?: string | null;
  created_at: string;
}

export type CheckinKind = 'morning' | 'night';
export type CheckinMode = 'active' | 'reduced' | 'stopped';
export type CheckinStatus = 'pending' | 'completed' | 'missed' | 'declined';

export interface CheckinPreference {
  user_id: number;
  morning_enabled: number;
  night_enabled: number;
  morning_mode: CheckinMode;
  night_mode: CheckinMode;
  morning_missed_streak: number;
  night_missed_streak: number;
  morning_next_prompt_date: string | null;
  night_next_prompt_date: string | null;
  updated_at: string;
}

export interface CheckinLog {
  id: number;
  user_id: number;
  kind: CheckinKind;
  scheduled_date: string;
  scheduled_at: string;
  status: CheckinStatus;
  score: number | null;
  event_type: string | null;
  note: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InterventionLog {
  id: number;
  user_id: number;
  diary_id: string;
  trigger_source: string;
  intervention_type: string;
  reason: string;
  created_at: string;
}

export interface SupportActionCard {
  id: number;
  user_id: number;
  diary_id: string;
  title: string;
  summary: string;
  steps: string[];
  created_at: string;
  updated_at: string;
}

export interface ChatTurn {
  id: number;
  user_id: number;
  diary_id: string;
  mode: 'vent' | 'support';
  user_message: string;
  assistant_message: string;
  tool_traces: Array<{ name: string; args: Record<string, unknown>; result: string }>;
  support_action_card_id: number | null;
  created_at: string;
}

export type SmallJoySource = 'manual' | 'system_recommended';
export type SmallJoyPeriod = 'today' | 'week' | 'month';

export interface SmallJoy {
  id: number;
  user_id: number;
  content: string;
  source: SmallJoySource;
  created_at: string;
  updated_at: string;
}

// 初始化数据库表
export function initDatabase() {
  try {
    db.exec(`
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

    db.exec(`
      CREATE TABLE IF NOT EXISTS diaries (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        timestamp INTEGER NOT NULL,
        weather TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        messages TEXT NOT NULL DEFAULT '[]',
        summary TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    const columns = db.prepare(`PRAGMA table_info(diaries)`).all() as Array<{ name: string }>;
    const hasSummaryColumn = columns.some((column) => column.name === 'summary');
    if (!hasSummaryColumn) {
      db.exec(`ALTER TABLE diaries ADD COLUMN summary TEXT`);
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_diaries_user_id_timestamp
      ON diaries(user_id, timestamp DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS user_states (
        user_id INTEGER PRIMARY KEY,
        current_mood TEXT NOT NULL DEFAULT 'stable',
        risk_level TEXT NOT NULL DEFAULT 'low',
        stressors TEXT NOT NULL DEFAULT '[]',
        trend TEXT NOT NULL DEFAULT 'steady',
        last_intervention TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS intervention_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        diary_id TEXT NOT NULL,
        trigger_source TEXT NOT NULL,
        intervention_type TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_intervention_logs_user_created_at
      ON intervention_logs(user_id, created_at DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS sense_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        diary_id TEXT NOT NULL,
        mood TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        stressors TEXT NOT NULL DEFAULT '[]',
        trend TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE
      )
    `);

    const senseLogColumns = db.prepare(`PRAGMA table_info(sense_logs)`).all() as Array<{ name: string }>;
    if (!senseLogColumns.some((column) => column.name === 'source_type')) {
      db.exec(`ALTER TABLE sense_logs ADD COLUMN source_type TEXT NOT NULL DEFAULT 'chat'`);
    }
    if (!senseLogColumns.some((column) => column.name === 'score')) {
      db.exec(`ALTER TABLE sense_logs ADD COLUMN score INTEGER`);
    }
    if (!senseLogColumns.some((column) => column.name === 'event_type')) {
      db.exec(`ALTER TABLE sense_logs ADD COLUMN event_type TEXT`);
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_sense_logs_user_created_at
      ON sense_logs(user_id, created_at DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS checkin_preferences (
        user_id INTEGER PRIMARY KEY,
        morning_enabled INTEGER NOT NULL DEFAULT 1,
        night_enabled INTEGER NOT NULL DEFAULT 1,
        morning_mode TEXT NOT NULL DEFAULT 'active',
        night_mode TEXT NOT NULL DEFAULT 'active',
        morning_missed_streak INTEGER NOT NULL DEFAULT 0,
        night_missed_streak INTEGER NOT NULL DEFAULT 0,
        morning_next_prompt_date TEXT,
        night_next_prompt_date TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS checkin_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        scheduled_date TEXT NOT NULL,
        scheduled_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        score INTEGER,
        event_type TEXT,
        note TEXT,
        responded_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_checkin_logs_user_kind_date
      ON checkin_logs(user_id, kind, scheduled_date)
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_checkin_logs_user_status
      ON checkin_logs(user_id, status, scheduled_at DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS support_action_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        diary_id TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        steps TEXT NOT NULL DEFAULT '[]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_support_action_cards_user_updated_at
      ON support_action_cards(user_id, updated_at DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS chat_turns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        diary_id TEXT NOT NULL,
        mode TEXT NOT NULL,
        user_message TEXT NOT NULL,
        assistant_message TEXT NOT NULL,
        tool_traces TEXT NOT NULL DEFAULT '[]',
        support_action_card_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE,
        FOREIGN KEY (support_action_card_id) REFERENCES support_action_cards(id) ON DELETE SET NULL
      )
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_chat_turns_user_created_at
      ON chat_turns(user_id, created_at DESC)
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS small_joys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'manual',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_small_joys_user_created_at
      ON small_joys(user_id, created_at DESC)
    `);

    console.log('数据库初始化完成');
  } catch (error) {
    console.error('数据库初始化失败:', error);
  }
}

// 用户相关操作
export const userOperations = {
  // 通过邮箱查找用户
  findByEmail: (email: string): User | undefined => {
    try {
      const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
      return stmt.get(email) as User | undefined;
    } catch (error) {
      console.error('查询用户失败:', error);
      return undefined;
    }
  },

  // 通过手机号查找用户
  findByPhone: (phone: string): User | undefined => {
    try {
      const stmt = db.prepare('SELECT * FROM users WHERE phone = ?');
      return stmt.get(phone) as User | undefined;
    } catch (error) {
      console.error('查询用户失败:', error);
      return undefined;
    }
  },

  // 通过ID查找用户
  findById: (id: number): Omit<User, 'password'> | undefined => {
    try {
      const stmt = db.prepare('SELECT id, email, phone, name, created_at, updated_at FROM users WHERE id = ?');
      return stmt.get(id) as Omit<User, 'password'> | undefined;
    } catch (error) {
      console.error('查询用户失败:', error);
      return undefined;
    }
  },

  // 验证用户密码（邮箱登录）
  verifyEmailPassword: (email: string, password: string): Omit<User, 'password'> | null => {
    try {
      const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
      const user = stmt.get(email) as User | undefined;
      
      if (!user) return null;
      
      const isValid = bcrypt.compareSync(password, user.password);
      if (!isValid) return null;
      
      const { password: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } catch (error) {
      console.error('验证用户失败:', error);
      return null;
    }
  },

  // 验证用户密码（手机号登录）
  verifyPhonePassword: (phone: string, password: string): Omit<User, 'password'> | null => {
    try {
      const stmt = db.prepare('SELECT * FROM users WHERE phone = ?');
      const user = stmt.get(phone) as User | undefined;
      
      if (!user) return null;
      
      const isValid = bcrypt.compareSync(password, user.password);
      if (!isValid) return null;
      
      const { password: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } catch (error) {
      console.error('验证用户失败:', error);
      return null;
    }
  },

  // 创建新用户（密码自动加密）
  createUser: (email: string | null, phone: string | null, password: string, name?: string): number | bigint => {
    try {
      const hashedPassword = bcrypt.hashSync(password, 10);
      const stmt = db.prepare(`
        INSERT INTO users (email, phone, password, name) 
        VALUES (?, ?, ?, ?)
      `);
      const info = stmt.run(email || null, phone || null, hashedPassword, name || null);
      return info.lastInsertRowid;
    } catch (error) {
      console.error('创建用户失败:', error);
      throw error;
    }
  },

  // 检查邮箱是否已存在
  emailExists: (email: string): boolean => {
    try {
      const stmt = db.prepare('SELECT 1 FROM users WHERE email = ?');
      return !!stmt.get(email);
    } catch (error) {
      return false;
    }
  },

  // 检查手机号是否已存在
  phoneExists: (phone: string): boolean => {
    try {
      const stmt = db.prepare('SELECT 1 FROM users WHERE phone = ?');
      return !!stmt.get(phone);
    } catch (error) {
      return false;
    }
  },
};

const mapDiaryRow = (row: any): Diary => ({
  ...row,
  messages: row?.messages ? JSON.parse(row.messages) : [],
});

const mapUserStateRow = (row: any): UserState => ({
  ...row,
  stressors: row?.stressors ? JSON.parse(row.stressors) : [],
});

const mapSenseLogRow = (row: any): SenseLog => ({
  ...row,
  stressors: row?.stressors ? JSON.parse(row.stressors) : [],
});

const mapCheckinPreferenceRow = (row: any): CheckinPreference => ({
  ...row,
});

const mapCheckinLogRow = (row: any): CheckinLog => ({
  ...row,
});

const mapSupportActionCardRow = (row: any): SupportActionCard => ({
  ...row,
  steps: row?.steps ? JSON.parse(row.steps) : [],
});

const mapChatTurnRow = (row: any): ChatTurn => ({
  ...row,
  tool_traces: row?.tool_traces ? JSON.parse(row.tool_traces) : [],
});

const mapSmallJoyRow = (row: any): SmallJoy => ({
  ...row,
});

export const diaryOperations = {
  findAllByUserId: (userId: number): Diary[] => {
    try {
      const stmt = db.prepare(`
        SELECT id, user_id, timestamp, weather, location, messages, summary, created_at, updated_at
        FROM diaries
        WHERE user_id = ?
        ORDER BY timestamp DESC
      `);
      return (stmt.all(userId) as any[]).map(mapDiaryRow);
    } catch (error) {
      console.error('查询日记列表失败:', error);
      return [];
    }
  },

  findById: (id: string, userId: number): Diary | undefined => {
    try {
      const stmt = db.prepare(`
        SELECT id, user_id, timestamp, weather, location, messages, summary, created_at, updated_at
        FROM diaries
        WHERE id = ? AND user_id = ?
      `);
      const row = stmt.get(id, userId) as any;
      return row ? mapDiaryRow(row) : undefined;
    } catch (error) {
      console.error('查询日记失败:', error);
      return undefined;
    }
  },

  create: (input: {
    id: string;
    userId: number;
    timestamp: number;
    weather: string;
    location: string;
    messages?: DiaryMessage[];
  }): Diary => {
    try {
      const stmt = db.prepare(`
        INSERT INTO diaries (id, user_id, timestamp, weather, location, messages)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const messages = JSON.stringify(input.messages ?? []);
      stmt.run(
        input.id,
        input.userId,
        input.timestamp,
        input.weather,
        input.location,
        messages
      );
      return diaryOperations.findById(input.id, input.userId)!;
    } catch (error) {
      console.error('创建日记失败:', error);
      throw error;
    }
  },

  update: (id: string, userId: number, updates: Partial<{
    timestamp: number;
    weather: string;
    location: string;
    messages: DiaryMessage[];
    summary: string | null;
  }>): Diary | undefined => {
    try {
      const existingDiary = diaryOperations.findById(id, userId);

      if (!existingDiary) {
        return undefined;
      }

      const nextDiary = {
        timestamp: updates.timestamp ?? existingDiary.timestamp,
        weather: updates.weather ?? existingDiary.weather,
        location: updates.location ?? existingDiary.location,
        messages: updates.messages ?? existingDiary.messages,
        summary: updates.summary ?? existingDiary.summary ?? null,
      };

      const stmt = db.prepare(`
        UPDATE diaries
        SET timestamp = ?, weather = ?, location = ?, messages = ?, summary = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ?
      `);
      stmt.run(
        nextDiary.timestamp,
        nextDiary.weather,
        nextDiary.location,
        JSON.stringify(nextDiary.messages),
        nextDiary.summary,
        id,
        userId
      );

      return diaryOperations.findById(id, userId);
    } catch (error) {
      console.error('更新日记失败:', error);
      return undefined;
    }
  },

  delete: (id: string, userId: number): boolean => {
    try {
      const stmt = db.prepare('DELETE FROM diaries WHERE id = ? AND user_id = ?');
      const result = stmt.run(id, userId);
      return result.changes > 0;
    } catch (error) {
      console.error('删除日记失败:', error);
      return false;
    }
  },
};

export const userStateOperations = {
  findByUserId: (userId: number): UserState | undefined => {
    try {
      const stmt = db.prepare(`
        SELECT user_id, current_mood, risk_level, stressors, trend, last_intervention, updated_at
        FROM user_states
        WHERE user_id = ?
      `);
      const row = stmt.get(userId) as any;
      return row ? mapUserStateRow(row) : undefined;
    } catch (error) {
      console.error('查询用户状态失败:', error);
      return undefined;
    }
  },

  upsert: (
    userId: number,
    updates: Partial<Omit<UserState, 'user_id' | 'updated_at'>> & { current_mood: string; risk_level: RiskLevel }
  ): UserState | undefined => {
    try {
      const existing = userStateOperations.findByUserId(userId);
      const nextState = {
        current_mood: updates.current_mood ?? existing?.current_mood ?? 'stable',
        risk_level: updates.risk_level ?? existing?.risk_level ?? 'low',
        stressors: updates.stressors ?? existing?.stressors ?? [],
        trend: updates.trend ?? existing?.trend ?? 'steady',
        last_intervention: updates.last_intervention ?? existing?.last_intervention ?? null,
      };

      const stmt = db.prepare(`
        INSERT INTO user_states (user_id, current_mood, risk_level, stressors, trend, last_intervention, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          current_mood = excluded.current_mood,
          risk_level = excluded.risk_level,
          stressors = excluded.stressors,
          trend = excluded.trend,
          last_intervention = excluded.last_intervention,
          updated_at = CURRENT_TIMESTAMP
      `);

      stmt.run(
        userId,
        nextState.current_mood,
        nextState.risk_level,
        JSON.stringify(nextState.stressors),
        nextState.trend,
        nextState.last_intervention
      );

      return userStateOperations.findByUserId(userId);
    } catch (error) {
      console.error('更新用户状态失败:', error);
      return undefined;
    }
  },
};

export const senseLogOperations = {
  create: (input: Omit<SenseLog, 'id' | 'created_at'>): SenseLog | undefined => {
    try {
      const stmt = db.prepare(`
        INSERT INTO sense_logs (user_id, diary_id, mood, risk_level, stressors, trend, reason, source_type, score, event_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        input.user_id,
        input.diary_id,
        input.mood,
        input.risk_level,
        JSON.stringify(input.stressors),
        input.trend,
        input.reason,
        input.source_type ?? 'chat',
        input.score ?? null,
        input.event_type ?? null
      );

      const selectStmt = db.prepare(`
        SELECT id, user_id, diary_id, mood, risk_level, stressors, trend, reason, source_type, score, event_type, created_at
        FROM sense_logs
        WHERE id = ?
      `);
      const row = selectStmt.get(result.lastInsertRowid) as any;
      return row ? mapSenseLogRow(row) : undefined;
    } catch (error) {
      console.error('写入感知日志失败:', error);
      return undefined;
    }
  },

  findLatestByUserId: (userId: number, limit = 5): SenseLog[] => {
    try {
      const stmt = db.prepare(`
        SELECT id, user_id, diary_id, mood, risk_level, stressors, trend, reason, source_type, score, event_type, created_at
        FROM sense_logs
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `);
      return (stmt.all(userId, limit) as any[]).map(mapSenseLogRow);
    } catch (error) {
      console.error('查询感知日志失败:', error);
      return [];
    }
  },
};

const CHECKIN_REDUCED_INTERVAL_DAYS = 3;

const formatDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const buildScheduledAt = (dateKey: string, hour: number) => `${dateKey} ${`${hour}`.padStart(2, '0')}:00:00`;

const addDays = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
};

const getKindField = (kind: CheckinKind, suffix: string) => `${kind}_${suffix}`;

const scoreToMood = (score: number, kind: CheckinKind) => {
  if (score >= 5) return kind === 'morning' ? '晨间状态很好' : '晚间整体愉快';
  if (score === 4) return kind === 'morning' ? '晨间状态平稳' : '晚间整体还不错';
  if (score === 3) return kind === 'morning' ? '晨间状态一般' : '晚间情绪一般';
  if (score === 2) return kind === 'morning' ? '晨间状态偏低' : '晚间情绪偏低';
  return kind === 'morning' ? '晨间状态较差' : '晚间情绪较差';
};

export const checkinPreferenceOperations = {
  getByUserId: (userId: number): CheckinPreference => {
    const existing = db.prepare(`
      SELECT user_id, morning_enabled, night_enabled, morning_mode, night_mode,
             morning_missed_streak, night_missed_streak, morning_next_prompt_date,
             night_next_prompt_date, updated_at
      FROM checkin_preferences
      WHERE user_id = ?
    `).get(userId) as any;

    if (existing) {
      return mapCheckinPreferenceRow(existing);
    }

    db.prepare(`
      INSERT INTO checkin_preferences (user_id)
      VALUES (?)
      ON CONFLICT(user_id) DO NOTHING
    `).run(userId);

    const created = db.prepare(`
      SELECT user_id, morning_enabled, night_enabled, morning_mode, night_mode,
             morning_missed_streak, night_missed_streak, morning_next_prompt_date,
             night_next_prompt_date, updated_at
      FROM checkin_preferences
      WHERE user_id = ?
    `).get(userId) as any;

    return mapCheckinPreferenceRow(created);
  },

  updateByUserId: (
    userId: number,
    updates: Partial<Omit<CheckinPreference, 'user_id' | 'updated_at'>>
  ): CheckinPreference => {
    const existing = checkinPreferenceOperations.getByUserId(userId);
    const next = {
      morning_enabled: updates.morning_enabled ?? existing.morning_enabled,
      night_enabled: updates.night_enabled ?? existing.night_enabled,
      morning_mode: updates.morning_mode ?? existing.morning_mode,
      night_mode: updates.night_mode ?? existing.night_mode,
      morning_missed_streak: updates.morning_missed_streak ?? existing.morning_missed_streak,
      night_missed_streak: updates.night_missed_streak ?? existing.night_missed_streak,
      morning_next_prompt_date: updates.morning_next_prompt_date ?? existing.morning_next_prompt_date,
      night_next_prompt_date: updates.night_next_prompt_date ?? existing.night_next_prompt_date,
    };

    db.prepare(`
      UPDATE checkin_preferences
      SET morning_enabled = ?, night_enabled = ?, morning_mode = ?, night_mode = ?,
          morning_missed_streak = ?, night_missed_streak = ?,
          morning_next_prompt_date = ?, night_next_prompt_date = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).run(
      next.morning_enabled,
      next.night_enabled,
      next.morning_mode,
      next.night_mode,
      next.morning_missed_streak,
      next.night_missed_streak,
      next.morning_next_prompt_date,
      next.night_next_prompt_date,
      userId
    );

    return checkinPreferenceOperations.getByUserId(userId);
  },
};

export const checkinLogOperations = {
  findActiveByUserId: (userId: number, now = new Date()): CheckinLog | undefined => {
    const preference = checkinLogOperations.refreshStatus(userId, now);
    const today = formatDateKey(now);
    const nowKey = `${today} ${`${now.getHours()}`.padStart(2, '0')}:${`${now.getMinutes()}`.padStart(2, '0')}:00`;

    const pendingLogs = db.prepare(`
      SELECT id, user_id, kind, scheduled_date, scheduled_at, status, score, event_type, note, responded_at, created_at, updated_at
      FROM checkin_logs
      WHERE user_id = ? AND status = 'pending'
      ORDER BY scheduled_at ASC, id ASC
    `).all(userId) as any[];

    return pendingLogs
      .map(mapCheckinLogRow)
      .find((log) => {
        const enabled = log.kind === 'morning' ? preference.morning_enabled : preference.night_enabled;
        const mode = log.kind === 'morning' ? preference.morning_mode : preference.night_mode;
        return enabled === 1 && mode !== 'stopped' && log.scheduled_at <= nowKey;
      });
  },

  refreshStatus: (userId: number, now = new Date()): CheckinPreference => {
    let preference = checkinPreferenceOperations.getByUserId(userId);
    const today = formatDateKey(now);

    (['morning', 'night'] as CheckinKind[]).forEach((kind) => {
      const enabledField = getKindField(kind, 'enabled') as keyof CheckinPreference;
      const modeField = getKindField(kind, 'mode') as keyof CheckinPreference;
      const nextField = getKindField(kind, 'next_prompt_date') as keyof CheckinPreference;
      const streakField = getKindField(kind, 'missed_streak') as keyof CheckinPreference;
      const hour = kind === 'morning' ? 8 : 22;
      const scheduledAt = buildScheduledAt(today, hour);

      if ((preference[enabledField] as number) !== 1 || preference[modeField] === 'stopped') {
        return;
      }

      const nextPromptDate = preference[nextField] as string | null;
      if (nextPromptDate && today < nextPromptDate) {
        return;
      }

      db.prepare(`
        INSERT INTO checkin_logs (user_id, kind, scheduled_date, scheduled_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id, kind, scheduled_date) DO NOTHING
      `).run(userId, kind, today, scheduledAt);
    });

    const oldPendingRows = db.prepare(`
      SELECT id, kind, scheduled_date
      FROM checkin_logs
      WHERE user_id = ? AND status = 'pending' AND scheduled_date < ?
      ORDER BY scheduled_date ASC, id ASC
    `).all(userId, today) as Array<{ id: number; kind: CheckinKind; scheduled_date: string }>;

    oldPendingRows.forEach((row) => {
      db.prepare(`
        UPDATE checkin_logs
        SET status = 'missed', updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(row.id);

      const streakField = getKindField(row.kind, 'missed_streak') as keyof CheckinPreference;
      const modeField = getKindField(row.kind, 'mode') as keyof CheckinPreference;
      const nextField = getKindField(row.kind, 'next_prompt_date') as keyof CheckinPreference;
      const currentStreak = Number(preference[streakField] ?? 0) + 1;
      const nextUpdates: Partial<Omit<CheckinPreference, 'user_id' | 'updated_at'>> = {
        [streakField]: currentStreak,
      };

      if (currentStreak >= 3) {
        nextUpdates[modeField] = 'reduced';
        nextUpdates[nextField] = addDays(today, CHECKIN_REDUCED_INTERVAL_DAYS);
        nextUpdates[streakField] = 0;
      }

      preference = checkinPreferenceOperations.updateByUserId(userId, nextUpdates);
    });

    return preference;
  },

  createTestPrompt: (userId: number, kind: CheckinKind, now = new Date()) => {
    const today = formatDateKey(now);
    const scheduledAt = buildScheduledAt(today, kind === 'morning' ? 8 : 22);

    checkinPreferenceOperations.updateByUserId(userId, {
      [getKindField(kind, 'enabled')]: 1,
      [getKindField(kind, 'mode')]: 'active',
      [getKindField(kind, 'next_prompt_date')]: null,
    } as Partial<Omit<CheckinPreference, 'user_id' | 'updated_at'>>);

    db.prepare(`
      UPDATE checkin_logs
      SET status = 'missed', updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND kind = ? AND status = 'pending'
    `).run(userId, kind);

    db.prepare(`
      INSERT INTO checkin_logs (user_id, kind, scheduled_date, scheduled_at, status)
      VALUES (?, ?, ?, ?, 'pending')
      ON CONFLICT(user_id, kind, scheduled_date) DO UPDATE SET
        scheduled_at = excluded.scheduled_at,
        status = 'pending',
        score = NULL,
        event_type = NULL,
        note = NULL,
        responded_at = NULL,
        updated_at = CURRENT_TIMESTAMP
    `).run(userId, kind, today, scheduledAt);

    const row = db.prepare(`
      SELECT id, user_id, kind, scheduled_date, scheduled_at, status, score, event_type, note, responded_at, created_at, updated_at
      FROM checkin_logs
      WHERE user_id = ? AND kind = ? AND scheduled_date = ?
      LIMIT 1
    `).get(userId, kind, today) as any;

    return row ? mapCheckinLogRow(row) : undefined;
  },

  submit: (params: {
    userId: number;
    diaryId: string;
    kind: CheckinKind;
    score: number;
    eventType?: string;
    note?: string;
  }): { log?: CheckinLog; preference: CheckinPreference } => {
    checkinLogOperations.refreshStatus(params.userId, new Date());
    const active = db.prepare(`
      SELECT id, user_id, kind, scheduled_date, scheduled_at, status, score, event_type, note, responded_at, created_at, updated_at
      FROM checkin_logs
      WHERE user_id = ? AND kind = ? AND status = 'pending'
      ORDER BY scheduled_at DESC, id DESC
      LIMIT 1
    `).get(params.userId, params.kind) as any;

    if (!active) {
      return { preference: checkinPreferenceOperations.getByUserId(params.userId) };
    }

    db.prepare(`
      UPDATE checkin_logs
      SET status = 'completed', score = ?, event_type = ?, note = ?, responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(params.score, params.eventType ?? null, params.note ?? null, active.id);

    const preference = checkinPreferenceOperations.updateByUserId(params.userId, {
      [getKindField(params.kind, 'missed_streak')]: 0,
      [getKindField(params.kind, 'mode')]: 'active',
      [getKindField(params.kind, 'next_prompt_date')]: null,
    } as Partial<Omit<CheckinPreference, 'user_id' | 'updated_at'>>);

    senseLogOperations.create({
      user_id: params.userId,
      diary_id: params.diaryId,
      mood: scoreToMood(params.score, params.kind),
      risk_level: params.score <= 2 ? 'medium' : 'low',
      stressors: params.eventType ? [params.eventType] : [],
      trend: 'steady',
      reason: params.note?.trim() || `${params.kind === 'morning' ? '晨间' : '晚间'}打卡评分 ${params.score} 分`,
      source_type: params.kind,
      score: params.score,
      event_type: params.eventType ?? null,
    });

    const row = db.prepare(`
      SELECT id, user_id, kind, scheduled_date, scheduled_at, status, score, event_type, note, responded_at, created_at, updated_at
      FROM checkin_logs
      WHERE id = ?
    `).get(active.id) as any;

    return {
      log: row ? mapCheckinLogRow(row) : undefined,
      preference,
    };
  },

  decline: (userId: number, kind: CheckinKind) => {
    checkinLogOperations.refreshStatus(userId, new Date());
    const active = db.prepare(`
      SELECT id
      FROM checkin_logs
      WHERE user_id = ? AND kind = ? AND status = 'pending'
      ORDER BY scheduled_at DESC, id DESC
      LIMIT 1
    `).get(userId, kind) as { id: number } | undefined;

    if (active) {
      db.prepare(`
        UPDATE checkin_logs
        SET status = 'declined', responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(active.id);
    }

    return checkinPreferenceOperations.updateByUserId(userId, {
      [getKindField(kind, 'enabled')]: 0,
      [getKindField(kind, 'mode')]: 'stopped',
      [getKindField(kind, 'next_prompt_date')]: null,
    } as Partial<Omit<CheckinPreference, 'user_id' | 'updated_at'>>);
  },

  listLatestByUserId: (userId: number, limit = 10): CheckinLog[] => {
    const rows = db.prepare(`
      SELECT id, user_id, kind, scheduled_date, scheduled_at, status, score, event_type, note, responded_at, created_at, updated_at
      FROM checkin_logs
      WHERE user_id = ?
      ORDER BY scheduled_at DESC, id DESC
      LIMIT ?
    `).all(userId, limit) as any[];

    return rows.map(mapCheckinLogRow);
  },
};

export const interventionLogOperations = {
  create: (input: Omit<InterventionLog, 'id' | 'created_at'>): InterventionLog | undefined => {
    try {
      const stmt = db.prepare(`
        INSERT INTO intervention_logs (user_id, diary_id, trigger_source, intervention_type, reason)
        VALUES (?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        input.user_id,
        input.diary_id,
        input.trigger_source,
        input.intervention_type,
        input.reason
      );
      const selectStmt = db.prepare(`
        SELECT id, user_id, diary_id, trigger_source, intervention_type, reason, created_at
        FROM intervention_logs
        WHERE id = ?
      `);
      return selectStmt.get(result.lastInsertRowid) as InterventionLog | undefined;
    } catch (error) {
      console.error('写入干预日志失败:', error);
      return undefined;
    }
  },
};

export const supportActionCardOperations = {
  createOrUpdate: (input: Omit<SupportActionCard, 'id' | 'created_at' | 'updated_at'>): SupportActionCard | undefined => {
    try {
      const existingStmt = db.prepare(`
        SELECT id, user_id, diary_id, title, summary, steps, created_at, updated_at
        FROM support_action_cards
        WHERE user_id = ? AND diary_id = ?
        ORDER BY updated_at DESC, id DESC
        LIMIT 1
      `);
      const existing = existingStmt.get(input.user_id, input.diary_id) as any;

      if (existing) {
        const updateStmt = db.prepare(`
          UPDATE support_action_cards
          SET title = ?, summary = ?, steps = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `);
        updateStmt.run(input.title, input.summary, JSON.stringify(input.steps), existing.id);
        const row = existingStmt.get(input.user_id, input.diary_id) as any;
        return row ? mapSupportActionCardRow(row) : undefined;
      }

      const insertStmt = db.prepare(`
        INSERT INTO support_action_cards (user_id, diary_id, title, summary, steps)
        VALUES (?, ?, ?, ?, ?)
      `);
      insertStmt.run(input.user_id, input.diary_id, input.title, input.summary, JSON.stringify(input.steps));
      const row = existingStmt.get(input.user_id, input.diary_id) as any;
      return row ? mapSupportActionCardRow(row) : undefined;
    } catch (error) {
      console.error('写入支持行动卡失败:', error);
      return undefined;
    }
  },

  findLatestByUserAndDiary: (userId: number, diaryId: string): SupportActionCard | undefined => {
    try {
      const stmt = db.prepare(`
        SELECT id, user_id, diary_id, title, summary, steps, created_at, updated_at
        FROM support_action_cards
        WHERE user_id = ? AND diary_id = ?
        ORDER BY updated_at DESC, id DESC
        LIMIT 1
      `);
      const row = stmt.get(userId, diaryId) as any;
      return row ? mapSupportActionCardRow(row) : undefined;
    } catch (error) {
      console.error('查询支持行动卡失败:', error);
      return undefined;
    }
  },
};

export const chatTurnOperations = {
  create: (input: Omit<ChatTurn, 'id' | 'created_at'>): ChatTurn | undefined => {
    try {
      const stmt = db.prepare(`
        INSERT INTO chat_turns (user_id, diary_id, mode, user_message, assistant_message, tool_traces, support_action_card_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        input.user_id,
        input.diary_id,
        input.mode,
        input.user_message,
        input.assistant_message,
        JSON.stringify(input.tool_traces),
        input.support_action_card_id
      );
      const selectStmt = db.prepare(`
        SELECT id, user_id, diary_id, mode, user_message, assistant_message, tool_traces, support_action_card_id, created_at
        FROM chat_turns
        WHERE id = ?
      `);
      const row = selectStmt.get(result.lastInsertRowid) as any;
      return row ? mapChatTurnRow(row) : undefined;
    } catch (error) {
      console.error('写入聊天轮次失败:', error);
      return undefined;
    }
  },
};

const getPeriodStart = (period: SmallJoyPeriod) => {
  const now = new Date();
  const start = new Date(now);

  if (period === 'today') {
    start.setHours(0, 0, 0, 0);
    return start.toISOString().slice(0, 19).replace('T', ' ');
  }

  if (period === 'week') {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    return start.toISOString().slice(0, 19).replace('T', ' ');
  }

  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  return start.toISOString().slice(0, 19).replace('T', ' ');
};

export const smallJoyOperations = {
  create: (input: Omit<SmallJoy, 'id' | 'created_at' | 'updated_at'>): SmallJoy | undefined => {
    try {
      const stmt = db.prepare(`
        INSERT INTO small_joys (user_id, content, source)
        VALUES (?, ?, ?)
      `);
      const result = stmt.run(input.user_id, input.content.trim(), input.source);
      const row = db.prepare(`
        SELECT id, user_id, content, source, created_at, updated_at
        FROM small_joys
        WHERE id = ?
      `).get(result.lastInsertRowid) as any;
      return row ? mapSmallJoyRow(row) : undefined;
    } catch (error) {
      console.error('写入小确幸失败:', error);
      return undefined;
    }
  },

  listByUserId: (userId: number, period: SmallJoyPeriod = 'today', limit = 50): SmallJoy[] => {
    try {
      const rows = db.prepare(`
        SELECT id, user_id, content, source, created_at, updated_at
        FROM small_joys
        WHERE user_id = ? AND created_at >= ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `).all(userId, getPeriodStart(period), limit) as any[];
      return rows.map(mapSmallJoyRow);
    } catch (error) {
      console.error('查询小确幸失败:', error);
      return [];
    }
  },

  findLatestByUserId: (userId: number): SmallJoy | undefined => {
    try {
      const row = db.prepare(`
        SELECT id, user_id, content, source, created_at, updated_at
        FROM small_joys
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `).get(userId) as any;
      return row ? mapSmallJoyRow(row) : undefined;
    } catch (error) {
      console.error('查询最新小确幸失败:', error);
      return undefined;
    }
  },

  shouldRecommendByNightScores: (userId: number): boolean => {
    try {
      const todayCountRow = db.prepare(`
        SELECT COUNT(1) AS count
        FROM small_joys
        WHERE user_id = ? AND created_at >= ?
      `).get(userId, getPeriodStart('today')) as { count: number } | undefined;

      if ((todayCountRow?.count ?? 0) > 0) {
        return false;
      }

      const rows = db.prepare(`
        SELECT score
        FROM checkin_logs
        WHERE user_id = ? AND kind = 'night' AND status = 'completed' AND score IS NOT NULL
        ORDER BY COALESCE(responded_at, scheduled_at) DESC, id DESC
        LIMIT 2
      `).all(userId) as Array<{ score: number | null }>;

      return rows.length === 2 && rows.every((row) => typeof row.score === 'number' && row.score < 2);
    } catch (error) {
      console.error('判断小确幸推荐条件失败:', error);
      return false;
    }
  },
};

// 初始化数据库
initDatabase();

export default db;
