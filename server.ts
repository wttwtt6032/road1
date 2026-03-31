import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

// Load environment variables
import dotenv from "dotenv";
dotenv.config();

// Initialize AI client
const getApiKey = () => {
  return process.env.GEMINI_API_KEY || "";
};

const ai = new GoogleGenAI({ apiKey: getApiKey() });

const db = new Database("learning_ceo.db");
db.pragma("foreign_keys = ON");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    persona TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT NOT NULL,
    type TEXT DEFAULT 'long_term', -- long_term, simple
    deadline DATE,
    base_level TEXT,
    target_score TEXT,
    daily_time_minutes INTEGER,
    is_ai_interpreted INTEGER DEFAULT 1,
    resources_json TEXT,
    category TEXT,
    roadmap_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    goal_id INTEGER,
    user_id INTEGER,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'pending', -- pending, completed
    duration_minutes INTEGER,
    scheduled_date DATE,
    quadrant INTEGER,
    is_simple INTEGER DEFAULT 0,
    details TEXT,
    resource_json TEXT,
    FOREIGN KEY (goal_id) REFERENCES goals(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS daily_checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    date DATE DEFAULT CURRENT_DATE,
    mood TEXT,
    available_minutes INTEGER,
    ai_message TEXT,
    plan_json TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Migrations for existing tables
const usersInfo = db.prepare("PRAGMA table_info(users)").all();
if (!usersInfo.some((col: any) => col.name === 'password')) {
  db.exec("ALTER TABLE users ADD COLUMN password TEXT");
}

const goalsInfo = db.prepare("PRAGMA table_info(goals)").all();
if (!goalsInfo.some((col: any) => col.name === 'is_ai_interpreted')) {
  db.exec("ALTER TABLE goals ADD COLUMN is_ai_interpreted INTEGER DEFAULT 1");
}

const tasksInfo = db.prepare("PRAGMA table_info(tasks)").all();
if (!tasksInfo.some((col: any) => col.name === 'is_simple')) {
  db.exec("ALTER TABLE tasks ADD COLUMN is_simple INTEGER DEFAULT 0");
}
if (!tasksInfo.some((col: any) => col.name === 'details')) {
  db.exec("ALTER TABLE tasks ADD COLUMN details TEXT");
}
if (!tasksInfo.some((col: any) => col.name === 'resource_json')) {
  db.exec("ALTER TABLE tasks ADD COLUMN resource_json TEXT");
}

async function startServer() {
  try { db.exec("ALTER TABLE users ADD COLUMN persona TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE goals ADD COLUMN category TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE goals ADD COLUMN roadmap_json TEXT"); } catch (e) {}

const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Auth
  app.post("/api/register", (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "请输入用户名和密码" });
    
    try {
      const info = db.prepare("INSERT INTO users (username, password, persona) VALUES (?, ?, ?)").run(username, password, null);
      res.json({ id: info.lastInsertRowid, username, persona: null });
    } catch (e: any) {
      if (e.message.includes("UNIQUE constraint failed")) {
        // Auto-login if user already exists
        const user = db.prepare("SELECT id, username, persona, password FROM users WHERE username = ?").get(username);
        if (user.password !== password) {
          return res.status(401).json({ error: "密码错误" });
        }
        return res.json({ id: user.id, username: user.username, persona: user.persona });
      }
      throw e;
    }
  });

  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare("SELECT id, username, persona, password FROM users WHERE username = ?").get(username);
    
    if (!user) {
      // Auto-register if user doesn't exist
      const info = db.prepare("INSERT INTO users (username, password, persona) VALUES (?, ?, ?)").run(username, password, null);
      return res.json({ id: info.lastInsertRowid, username, persona: null });
    }
    
    if (user.password !== password) {
      return res.status(401).json({ error: "密码错误" });
    }
    
    res.json({ id: user.id, username: user.username, persona: user.persona });
  });

  app.get("/api/me", (req, res) => {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "缺少 userId" });
    const user = db.prepare("SELECT id, username, persona FROM users WHERE id = ?").get(userId);
    if (!user) {
      return res.status(404).json({ error: "用户不存在" });
    }
    res.json(user);
  });

  app.post("/api/user/persona", (req, res) => {
    const { userId, persona } = req.body;
    db.prepare("UPDATE users SET persona = ? WHERE id = ?").run(persona, userId);
    res.json({ success: true });
  });

  // Goals
  app.get("/api/goals", (req, res) => {
    const { userId } = req.query;
    const goals = db.prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC").all(userId);
    res.json(goals);
  });

  app.post("/api/goals", (req, res) => {
    const { userId, name, type, deadline, base_level, target_score, daily_time_minutes, is_ai_interpreted, resources_json, category, roadmap_json } = req.body;
    const info = db.prepare(`
      INSERT INTO goals (user_id, name, type, deadline, base_level, target_score, daily_time_minutes, is_ai_interpreted, resources_json, category, roadmap_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, name, type, deadline, base_level, target_score, daily_time_minutes, is_ai_interpreted !== undefined ? is_ai_interpreted : 1, resources_json, category, roadmap_json);
    res.json({ id: info.lastInsertRowid });
  });

  // Tasks
  app.get("/api/tasks", (req, res) => {
    const { userId, date } = req.query;
    let query = "SELECT * FROM tasks WHERE user_id = ?";
    const params = [userId];
    if (date) {
      query += " AND scheduled_date = ?";
      params.push(date);
    }
    const tasks = db.prepare(query).all(...params);
    res.json(tasks);
  });

  app.post("/api/tasks", (req, res) => {
    const { userId, goalId, name, scheduled_date, duration_minutes, is_simple, details, resource_json } = req.body;
    const info = db.prepare(`
      INSERT INTO tasks (user_id, goal_id, name, scheduled_date, duration_minutes, is_simple, details, resource_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, goalId, name, scheduled_date, duration_minutes, is_simple || 0, details, resource_json);
    res.json({ id: info.lastInsertRowid });
  });

  app.post("/api/tasks/batch", (req, res) => {
    const { tasks } = req.body;
    const insert = db.prepare(`
      INSERT INTO tasks (user_id, goal_id, name, scheduled_date, duration_minutes, is_simple, details, resource_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const transaction = db.transaction((tasksList) => {
      for (const task of tasksList) {
        insert.run(
          task.userId, 
          task.goalId, 
          task.name, 
          task.scheduled_date, 
          task.duration_minutes, 
          task.is_simple || 0,
          task.details,
          task.resource_json
        );
      }
    });
    
    transaction(tasks);
    res.json({ success: true });
  });

  app.post("/api/tasks/toggle", (req, res) => {
    const { id, status } = req.body;
    db.prepare("UPDATE tasks SET status = ? WHERE id = ?").run(status, id);
    res.json({ success: true });
  });

  // Stats
  app.get("/api/stats", (req, res) => {
    const { userId } = req.query;
    const total = db.prepare("SELECT COUNT(*) as count FROM tasks WHERE user_id = ? AND status = 'completed'").get(userId);
    const goalsCount = db.prepare("SELECT COUNT(*) as count FROM goals WHERE user_id = ?").get(userId);
    res.json({ completedTasks: total.count, activeGoals: goalsCount.count });
  });

  app.delete("/api/goals/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM tasks WHERE goal_id = ?").run(id);
    db.prepare("DELETE FROM goals WHERE id = ?").run(id);
    res.json({ success: true });
  });

  app.delete("/api/tasks/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // AI API endpoints
  app.post("/api/ai/generate-initial-plan", async (req, res) => {
    try {
      const goalDetails = req.body;
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(500).json({ error: "AI 服务配置错误，请联系管理员。" });
      }

      const isSimple = goalDetails.type === "simple";
      const today = new Date().toISOString().split('T')[0];
      
      const prompt = isSimple 
        ? `
        你现在是《前程》APP 的首席学习管家 (AI 学习 CEO)。
        用户想要设立一个简单的短期计划/任务。
        
        ## 计划详情:
        - 任务名称: ${goalDetails.name}
        - 截止日期: ${goalDetails.deadline} (今天日期是 ${today})
        - 任务补充信息/背景: ${goalDetails.context || "无"}
        
        ## 任务要求:
        1. 给出一个简短的执行建议。
        2. **精准资源推荐**：使用 Google Search 搜索并推荐 2-3 个与该任务**高度相关且真实有效**的学习资源（如官方文档、高质量教程、视频课程等），必须包含真实的 URL，拒绝编造链接。
        3. **全周期规划**：将这个任务拆解为具体的子步骤，确保任务覆盖从今天到截止日期的**每一天**（如果时间跨度较长，可以按阶段合并，但最后一天必须有明确的截止提醒）。
        4. **截止日期提醒**：在截止日期当天（${goalDetails.deadline}），必须安排一个名为"🚩 截止日期：${goalDetails.name}"的任务，时长设为 0，并在 details 中写明"今天是该计划的最后期限，请确保所有工作已完成并进行总结"。
        5. **具体量化**：任务名称必须具体且可量化。
        6. 为每个子步骤提供详细的"执行指南"或"学习资料说明"（details）。
        7. **学习路径 (roadmap)**：将整个任务拆解为 2-3 个关键阶段（里程碑）。
        8. **领域分类 (category)**：用一个词概括这个任务的领域（例如：编程、语言、职场、生活、运动等）。
        
        请以 JSON 格式输出。
        `
        : `
        你现在是《前程》APP 的首席学习管家 (AI 学习 CEO)。
        用户想要设立一个新的长期计划。
        
        ## 计划详情:
        - 目标名称: ${goalDetails.name}
        - 截止日期: ${goalDetails.deadline} (今天日期是 ${today})
        - 每天可用时长: ${goalDetails.daily_time_minutes} 分钟
        - 目标补充背景: ${goalDetails.context || "无"}

        ## 任务要求:
        1. 分析用户的目标。
        2. 给出整体的学习建议。
        3. **精准资源推荐**：使用 Google Search 搜索并推荐 3-5 个与该目标**高度相关、针对性强且真实有效**的高质量学习资源（如官方文档、权威教程、高分视频课程等），必须包含真实的 URL，拒绝编造链接。
        4. **全周期规划与频率分析**：给出从今天开始直到截止日期（${goalDetails.deadline}）的任务安排。
           - **深度思考执行频率**：分析该目标是否需要每天执行。例如，学习英语可能需要每天积累，但锻炼身体可能一周 3-5 次更合理。请结合目标性质，合理安排任务频率，不需要强求每天都有任务。
           - 前 7 天（或前几周）必须有非常具体的任务安排。
           - 后续到截止日期之前，可以按周或按阶段给出关键节点任务。
           - **截止日期提醒**：在截止日期当天（${goalDetails.deadline}），必须安排一个名为"🚩 目标达成：${goalDetails.name}"的任务，时长设为 0，并在 details 中写明"今天是目标的最终截止日，回顾你的成长并庆祝达成！"。
        5. **具体量化**：任务名称必须具体且可量化。
        6. 为每个任务提供详细的"执行指南"或"学习资料说明"（details）。
        7. **学习路径 (roadmap)**：将整个目标拆解为 3-5 个关键阶段（里程碑）。
        8. **领域分类 (category)**：用一个词概括这个目标的领域（例如：编程、语言、职场、生活、运动等）。
        
        请以 JSON 格式输出。
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              analysis: { type: Type.STRING },
              category: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    url: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    type: { type: Type.STRING }
                  },
                  required: ["name", "url", "reason"]
                }
              },
              roadmap: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phase: { type: Type.STRING },
                    description: { type: Type.STRING },
                    duration: { type: Type.STRING }
                  }
                }
              },
              initialTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    duration: { type: Type.NUMBER },
                    date: { type: Type.STRING, description: "YYYY-MM-DD" },
                    details: { type: Type.STRING, description: "具体的执行步骤或学习资料内容" },
                    resource: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        url: { type: Type.STRING }
                      }
                    }
                  },
                  required: ["name", "duration", "date", "details"]
                }
              }
            },
            required: ["analysis", "recommendations", "initialTasks"]
          }
        }
      });

      const text = response.text || "{}";
      const result = JSON.parse(text);
      res.json(result);
    } catch (error) {
      console.error("Error in generate-initial-plan:", error);
      res.status(500).json({ error: "生成计划失败，请重试。" });
    }
  });

  app.post("/api/ai/generate-daily-plan", async (req, res) => {
    try {
      const { mood, moodDescription, existingGoals, pendingTasks } = req.body;
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(500).json({ error: "AI 服务配置错误，请联系管理员。" });
      }

      const prompt = `
        你现在是《前程》APP 的首席学习管家 (AI 学习 CEO)。
        
        ## 用户今日输入:
        - 当前状态/心情: ${mood}
        - 心情描述: ${moodDescription || "无"}
        - 已有目标推进: ${JSON.stringify(existingGoals)}
        - 待办任务池: ${JSON.stringify(pendingTasks)}

        ## 核心算法要求:
        1. 情感共鸣与鼓励：根据用户的心情和描述，在 ceoMessage 中提供一段温暖、有力量的鼓励，帮助用户调整状态或保持动力。
        2. 多线统筹：重新计算所有任务的【重要/紧急】四象限。
        3. 动态容错：如果用户状态不好，给予安慰并合理减少任务量，挑选最核心的任务。
        4. **资源直达**：使用 Google Search 搜索并提供高质量、可点击的外链（如官方文档、权威教程等），确保链接真实有效，与任务高度相关。
        5. **重要**：任务名称必须具体且可量化。
        6. 为每个任务提供详细的"执行指南"或"学习资料说明"（details）。
        
        请严格按照 JSON 格式输出今日行动清单。
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ceoMessage: { type: Type.STRING },
              goals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    daysLeft: { type: Type.NUMBER }
                  },
                  required: ["name", "daysLeft"]
                }
              },
              actionList: {
                type: Type.OBJECT,
                properties: {
                  highPriority: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        duration: { type: Type.NUMBER },
                        quadrant: { type: Type.NUMBER },
                        details: { type: Type.STRING, description: "具体的执行步骤或学习资料内容" },
                        resource: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            url: { type: Type.STRING },
                            reason: { type: Type.STRING }
                          }
                        }
                      },
                      required: ["name", "duration", "quadrant", "details"]
                    }
                  },
                  steadyProgress: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        duration: { type: Type.NUMBER },
                        quadrant: { type: Type.NUMBER },
                        details: { type: Type.STRING, description: "具体的执行步骤或学习资料内容" },
                        resource: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            url: { type: Type.STRING },
                            reason: { type: Type.STRING }
                          }
                        }
                      },
                      required: ["name", "duration", "quadrant", "details"]
                    }
                  },
                  quickClear: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        duration: { type: Type.NUMBER },
                        quadrant: { type: Type.NUMBER },
                        details: { type: Type.STRING, description: "具体的执行步骤" }
                      },
                      required: ["name", "duration", "quadrant", "details"]
                    }
                  }
                },
                required: ["highPriority", "steadyProgress", "quickClear"]
              }
            },
            required: ["ceoMessage", "goals", "actionList"]
          }
        }
      });

      const text = response.text || "{}";
      const result = JSON.parse(text);
      res.json(result);
    } catch (error) {
      console.error("Error in generate-daily-plan:", error);
      res.status(500).json({ error: "生成每日计划失败，请重试。" });
    }
  });

  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { message, history } = req.body;
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(500).json({ error: "AI 服务配置错误，请联系管理员。" });
      }

      const prompt = `
        你现在是《前程》APP 的 AI 学习伴侣。
        你的任务是为用户提供情感支持、学习动力和建议。
        用户说: "${message}"
        
        请用温暖、鼓励且专业的语气回复。
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          ...history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] })),
          { role: 'user', parts: [{ text: prompt }] }
        ],
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
        }
      });

      res.json({ response: response.text || "抱歉，我现在有点累了，稍后再聊吧。" });
    } catch (error) {
      console.error("Error in chat:", error);
      res.status(500).json({ error: "聊天服务失败，请重试。" });
    }
  });

  app.post("/api/ai/generate-trends", async (req, res) => {
    try {
      const { persona } = req.body;
      const apiKey = getApiKey();
      if (!apiKey || !persona) {
        return res.json([]);
      }

      const prompt = `
        你现在是《前程》APP 的首席趋势分析师。
        用户的身份/人设是: "${persona}"
        
        请根据用户的人设，结合 2026 年最新的科技、商业、学习趋势，为该用户量身定制 3 个"学习趋势与机会"卡片。
        
        ## 要求:
        1. **高度相关**：趋势必须与用户的人设紧密相关，能够解决其痛点或提升其核心竞争力。
        2. **真实有效**：使用 Google Search 搜索并确保推荐的趋势和资源是真实存在的。
        3. **结构一致**：每个趋势包含：id, title, category, users (随机 1000-100000), match (随机 85-99), desc, context, previewPlan (3个步骤), previewResources (2个真实资源名称)。
        4. **语言**：使用中文。
        
        请以 JSON 数组格式输出。
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                users: { type: Type.NUMBER },
                match: { type: Type.NUMBER },
                desc: { type: Type.STRING },
                context: { type: Type.STRING },
                previewPlan: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                previewResources: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                }
              },
              required: ["id", "title", "category", "users", "match", "desc", "context", "previewPlan", "previewResources"]
            }
          }
        }
      });

      const text = response.text || "[]";
      const result = JSON.parse(text);
      res.json(result);
    } catch (error) {
      console.error("Error in generate-trends:", error);
      res.json([]);
    }
  });

  // Global error handler
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("Server Error:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
