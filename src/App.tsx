import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Calendar as CalendarIcon, 
  Clock, 
  Target, 
  Zap, 
  CheckCircle2, 
  Plus, 
  ChevronRight, 
  ExternalLink,
  MessageSquare,
  LayoutDashboard,
  Settings,
  ArrowRight,
  Loader2,
  Smile,
  Frown,
  Meh,
  User,
  LogOut,
  ChevronLeft,
  BookOpen,
  Calendar as CalendarIcon2,
  Trophy,
  Sparkles,
  Menu,
  X,
  Users,
  Trash2,
  RefreshCw,
  ThumbsUp,
  ThumbsDown
} from "lucide-react";
import { generateDailyPlan, generateInitialPlan, chatWithAI, generatePersonalizedTrends, DailyPlan, Goal } from "./services/ai";

type View = "login" | "onboarding" | "community" | "dashboard" | "setup" | "calendar" | "profile";

export default function App() {
  const [user, setUser] = useState<{ id: number; username: string; persona?: string } | null>(null);
  const [view, setView] = useState<View>("login");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [showCheckin, setShowCheckin] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [checkinData, setCheckinData] = useState({ mood: "🙂 一般", moodDescription: "" });
  
  // App state
  const [tasks, setTasks] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [stats, setStats] = useState({ completedTasks: 0, activeGoals: 0 });

  // Setup form state
  const [setupStep, setSetupStep] = useState(1);
  const [setupData, setSetupData] = useState({
    name: "",
    type: "long_term",
    deadline: "",
    base_level: "",
    target_score: "",
    daily_time_minutes: 120,
    is_ai_interpreted: true,
    context: ""
  });
  const [setupResult, setSetupResult] = useState<any>(null);

  useEffect(() => {
    const savedUser = localStorage.getItem("user");
    if (savedUser) {
      const u = JSON.parse(savedUser);
      // Verify user still exists in database (handles DB resets)
      fetch(`/api/me?userId=${u.id}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.id) {
            setUser(data);
            localStorage.setItem("user", JSON.stringify(data));
            setView(data.persona ? "community" : "onboarding");
          } else {
            handleLogout();
          }
        })
        .catch(() => {
          handleLogout();
        });
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchGoals();
      fetchTasks();
      fetchStats();
    }
  }, [user]);

  const fetchGoals = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/goals?userId=${user.id}`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch goals: ${res.status} ${text.slice(0, 100)}`);
      }
      const data = await res.json();
      setGoals(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchTasks = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/tasks?userId=${user.id}`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch tasks: ${res.status} ${text.slice(0, 100)}`);
      }
      const data = await res.json();
      setTasks(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchStats = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/stats?userId=${user.id}`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch stats: ${res.status} ${text.slice(0, 100)}`);
      }
      const data = await res.json();
      setStats(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogin = async (username: string, password?: string, isRegister?: boolean) => {
    setLoading(true);
    try {
      const endpoint = isRegister ? "/api/register" : "/api/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "登录失败");
      }
      
      const data = await res.json();
      setUser(data);
      localStorage.setItem("user", JSON.stringify(data));
      setView(data.persona ? "community" : "onboarding");
    } catch (e: any) {
      console.error(e);
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem("user");
    setView("login");
  };

  const handleCheckinSubmit = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const pendingTasks = tasks.filter(t => t.status === 'pending');
      const result = await generateDailyPlan(
        checkinData.mood,
        checkinData.moodDescription,
        goals,
        pendingTasks
      );
      setPlan(result);
      setShowCheckin(false);
    } catch (e: any) {
      console.error("Checkin error:", e);
      alert("AI 诊断失败，请重试。");
    } finally {
      setLoading(false);
    }
  };
  const handleSetupSubmit = async () => {
    if (!user || !setupData.deadline) return;
    setLoading(true);
    try {
      let result = { analysis: "已为您创建简单提醒任务。", recommendations: [], initialTasks: [] as any[] };
      
      if (setupData.is_ai_interpreted) {
        result = await generateInitialPlan(setupData);
      } else {
        // Simple reminder: just one task on the deadline
        result.initialTasks = [{
          name: `🚩 截止提醒：${setupData.name}`,
          date: setupData.deadline,
          duration: 0,
          details: "这是您手动创建的简单提醒任务。请确保在截止日期前完成相关工作。"
        }];
      }
      
      setSetupResult(result);
      
      // Save goal
      const goalRes = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          ...setupData,
          is_ai_interpreted: setupData.is_ai_interpreted ? 1 : 0,
          resources_json: JSON.stringify(result.recommendations || []),
          category: (result as any).category || null,
          roadmap_json: (result as any).roadmap ? JSON.stringify((result as any).roadmap) : null
        })
      });
      
      if (!goalRes.ok) {
        const text = await goalRes.text();
        throw new Error(`API Error (Goals): ${goalRes.status} ${text.slice(0, 100)}`);
      }
      
      const goalData = await goalRes.json();
      const goalId = goalData.id;

      // Save initial tasks to database in batch
      if (result.initialTasks && result.initialTasks.length > 0) {
        const tasksToSave = result.initialTasks.map((task: any) => ({
          userId: user.id,
          goalId: goalId,
          name: task.name,
          scheduled_date: task.date,
          duration_minutes: task.duration,
          is_simple: setupData.is_ai_interpreted ? 0 : 1,
          details: task.details,
          resource_json: task.resource ? JSON.stringify(task.resource) : null
        }));

        const batchRes = await fetch("/api/tasks/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: tasksToSave })
        });

        if (!batchRes.ok) {
          const text = await batchRes.text();
          throw new Error(`API Error (Batch Tasks): ${batchRes.status} ${text.slice(0, 100)}`);
        }
      }
      
      if (!setupData.is_ai_interpreted) {
        // If simple, just finish immediately
        setView("dashboard");
        setSetupStep(1);
        setSetupResult(null);
      } else {
        setSetupStep(2);
      }
      
      fetchGoals();
      fetchTasks();
      fetchStats();
    } catch (e: any) {
      console.error("Setup error details:", e);
      alert(`计划生成失败: ${e.message || "未知错误"}。请检查网络或重试。`);
    } finally {
      setLoading(false);
    }
  };

  const toggleTask = async (id: number, currentStatus: string) => {
    const newStatus = currentStatus === "completed" ? "pending" : "completed";
    await fetch("/api/tasks/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: newStatus })
    });
    fetchTasks();
    fetchStats();
  };

  const deleteTask = async (id: number) => {
    await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    fetchTasks();
    fetchStats();
  };

  const deleteGoal = async (id: number) => {
    await fetch(`/api/goals/${id}`, { method: "DELETE" });
    fetchGoals();
    fetchTasks();
    fetchStats();
  };

  const handleStartNewPlan = (initialName?: string, initialContext?: string) => {
    setSetupData({
      name: initialName || "",
      type: "long_term",
      deadline: "",
      base_level: "",
      target_score: "",
      daily_time_minutes: 120,
      is_ai_interpreted: true,
      context: initialContext || ""
    });
    setSetupStep(1);
    setSetupResult(null);
    setView("setup");
  };

  if (view === "login") {
    return <LoginScreen onLogin={handleLogin} loading={loading} />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-emerald-100 flex flex-col md:flex-row pb-20 md:pb-0">
      {/* Mobile Header */}
      <div className="md:hidden bg-white border-b border-black/5 p-4 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-black rounded-lg flex items-center justify-center text-white font-bold text-lg">前</div>
          <span className="font-semibold">前程 Future</span>
        </div>
        <button onClick={handleLogout} className="p-2 text-gray-400 hover:text-red-500">
          <LogOut size={20} />
        </button>
      </div>

      {/* Sidebar Navigation (Desktop) / Bottom Bar (Mobile) */}
      <nav className="fixed bottom-0 left-0 w-full md:sticky md:top-0 md:h-screen md:w-24 bg-white border-t md:border-t-0 md:border-r border-black/10 flex md:flex-col items-center justify-around md:justify-start py-2 md:py-8 z-40 shadow-[0_-4px_10px_rgba(0,0,0,0.03)] md:shadow-none">
        <div className="hidden md:flex w-12 h-12 bg-black rounded-2xl items-center justify-center text-white font-bold text-2xl">
          前
        </div>
        <div className="flex md:flex-col gap-1 md:gap-6 w-full md:w-auto px-2 md:px-0 items-center justify-around md:justify-start">
          <NavButton active={view === "community"} onClick={() => setView("community")} icon={Users} label="首页" />
          <NavButton active={view === "dashboard"} onClick={() => setView("dashboard")} icon={LayoutDashboard} label="进度" />
          <NavButton active={view === "calendar"} onClick={() => setView("calendar")} icon={CalendarIcon2} label="日历" />
          <NavButton active={view === "setup"} onClick={() => setView("setup")} icon={Plus} label="新计划" />
          <NavButton active={view === "profile"} onClick={() => setView("profile")} icon={User} label="我的" />
        </div>
        <div className="hidden md:block mt-auto mb-8">
          <button onClick={handleLogout} className="p-3 text-gray-400 hover:text-red-500 transition-colors">
            <LogOut size={24} />
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-h-screen overflow-x-hidden">
        <div className="max-w-6xl mx-auto px-4 md:px-12 py-8 md:py-12">
          <AnimatePresence mode="wait">
            {view === "onboarding" && (
              <OnboardingView 
                user={user} 
                onComplete={(persona: string) => {
                  setUser({ ...user, persona });
                  setView("community");
                }} 
              />
            )}
            {view === "community" && (
              <CommunityView 
                user={user} 
                tasks={tasks} 
                onNewPlan={handleStartNewPlan} 
                onSelectTask={setSelectedTask} 
              />
            )}
            {view === "dashboard" && (
              <DashboardView 
                user={user} 
                goals={goals} 
                tasks={tasks} 
                onToggleTask={toggleTask} 
                onDeleteTask={deleteTask}
                onDeleteGoal={deleteGoal}
                onNewPlan={handleStartNewPlan}
                onCheckin={() => setShowCheckin(true)}
                plan={plan}
                onSelectTask={setSelectedTask}
              />
            )}
            {view === "setup" && (
              <SetupWizard 
                step={setupStep} 
                data={setupData} 
                setData={setSetupData} 
                onNext={() => setSetupStep(setupStep + 1)}
                onBack={() => setSetupStep(setupStep - 1)}
                onSubmit={handleSetupSubmit}
                loading={loading}
                result={setupResult}
                onFinish={() => { setView("dashboard"); setSetupStep(1); setSetupResult(null); }}
                onSelectTask={setSelectedTask}
              />
            )}
            {view === "calendar" && (
              <CalendarView 
                selectedDate={selectedDate} 
                setSelectedDate={setSelectedDate} 
                tasks={tasks} 
                onToggleTask={toggleTask} 
                onDeleteTask={deleteTask}
                onSelectTask={setSelectedTask}
              />
            )}
            {view === "profile" && (
              <ProfileView user={user} stats={stats} />
            )}
          </AnimatePresence>
        </div>
      </main>

      {showCheckin && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 md:p-10 shadow-2xl relative"
          >
            <button onClick={() => setShowCheckin(false)} className="absolute top-6 right-6 p-2 text-gray-400 hover:text-black">
              <X size={24} />
            </button>
            <h3 className="text-2xl font-bold mb-2">AI 状态诊断</h3>
            <p className="text-gray-500 mb-8 text-sm">告诉 AI 首席管家您现在的状态，为您定制今日最优路径</p>
            
            <div className="space-y-6">
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">当前状态/心情</label>
                <div className="grid grid-cols-3 gap-3">
                  {["🔥 动力十足", "🙂 一般", "😴 疲惫"].map(m => (
                    <button 
                      key={m}
                      onClick={() => setCheckinData({ ...checkinData, mood: m })}
                      className={`py-3 rounded-2xl border-2 text-sm transition-all ${checkinData.mood === m ? "border-black bg-black text-white" : "border-gray-50 bg-gray-50 hover:border-gray-200"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">今日心情描述 (可选)</label>
                <textarea 
                  value={checkinData.moodDescription}
                  onChange={e => setCheckinData({ ...checkinData, moodDescription: e.target.value })}
                  placeholder="例如：今天天气很好，感觉充满干劲！或者：昨晚没睡好，有点累..."
                  className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 h-24 resize-none"
                />
              </div>

              <button 
                onClick={handleCheckinSubmit}
                disabled={loading}
                className="w-full py-4 bg-black text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="animate-spin" /> : <Sparkles size={20} />}
                开始 AI 诊断
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {selectedTask && (
        <TaskDetailModal 
          task={selectedTask} 
          onClose={() => setSelectedTask(null)} 
          onToggle={async () => {
            if (selectedTask.id) {
              await toggleTask(selectedTask.id, selectedTask.status);
              setSelectedTask(null);
            }
          }}
        />
      )}
    </div>
  );
}

function TaskDetailModal({ task, onClose, onToggle }: any) {
  const resource = typeof task.resource_json === 'string' ? JSON.parse(task.resource_json) : task.resource;
  
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white w-full max-w-xl rounded-[2.5rem] p-8 md:p-10 shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-40 h-40 bg-emerald-50 rounded-full -mr-20 -mt-20 blur-3xl opacity-50" />
        
        <button onClick={onClose} className="absolute top-6 right-6 p-2 text-gray-400 hover:text-black z-10">
          <X size={24} />
        </button>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-black text-white rounded-2xl flex items-center justify-center">
              <BookOpen size={24} />
            </div>
            <div>
              <h3 className="text-2xl font-bold">{task.name}</h3>
              <p className="text-gray-400 text-sm font-mono uppercase tracking-widest">{task.duration_minutes || task.duration} 分钟</p>
            </div>
          </div>

          <div className="space-y-8">
            <section>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3">执行指南 / 学习资料</h4>
              <div className="bg-gray-50 p-6 rounded-3xl border border-black/5">
                <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-wrap">
                  {task.details || "AI 正在为您整理详细的学习指南，请稍候..."}
                </p>
              </div>
            </section>

            {resource && (
              <section>
                <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3">推荐资源</h4>
                <a 
                  href={resource.url} 
                  target="_blank" 
                  rel="noreferrer"
                  className="flex items-center justify-between p-5 bg-emerald-50 rounded-3xl border border-emerald-100 group hover:border-emerald-500 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-emerald-600">
                      <ExternalLink size={20} />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-emerald-900">{resource.name}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">点击跳转学习资料</p>
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-emerald-300 group-hover:text-emerald-600 transition-all" />
                </a>
              </section>
            )}

            <div className="flex gap-4 pt-4">
              <button 
                onClick={onClose}
                className="flex-1 py-4 border border-black/10 rounded-2xl font-bold hover:bg-gray-50 transition-all"
              >
                返回
              </button>
              {task.id && (
                <button 
                  onClick={onToggle}
                  className={`flex-[2] py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 ${task.status === 'completed' ? 'bg-gray-100 text-gray-500' : 'bg-black text-white hover:bg-zinc-800'}`}
                >
                  {task.status === 'completed' ? <CheckCircle2 size={20} /> : <Zap size={20} />}
                  {task.status === 'completed' ? '已完成' : '标记为完成'}
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function NavButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: any; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`flex-1 md:flex-none flex flex-col items-center justify-center gap-1 p-2 md:p-4 rounded-2xl transition-all ${active ? "text-emerald-600 md:bg-emerald-50" : "text-gray-400 hover:text-black md:hover:bg-gray-50"}`}
    >
      <Icon size={24} className={active ? "scale-110 transition-transform" : ""} />
      <span className={`text-[10px] font-bold md:mt-1 ${active ? "opacity-100" : "opacity-60"}`}>{label}</span>
    </button>
  );
}

function LoginScreen({ onLogin, loading }: { onLogin: (u: string, p: string, r: boolean) => void; loading: boolean }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isRegister, setIsRegister] = useState(false);
  
  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-[2.5rem] p-10 shadow-2xl"
      >
        <div className="w-16 h-16 bg-black rounded-2xl flex items-center justify-center text-white font-bold text-3xl mb-8">前</div>
        <h1 className="text-3xl font-bold tracking-tight mb-2">{isRegister ? "创建新账户" : "欢迎来到前程"}</h1>
        <p className="text-gray-500 mb-10">{isRegister ? "开启您的 AI 学习之旅" : "您的 AI 首席学习管家已就绪"}</p>
        
        <div className="space-y-6">
          <div>
            <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2 block">用户名</label>
            <input 
              type="text" 
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="输入您的学习代号"
              className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2 block">密码</label>
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="输入您的密码"
              className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />
          </div>
          <button 
            onClick={() => onLogin(username, password, isRegister)}
            disabled={loading || !username || !password}
            className="w-full py-4 bg-black text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 className="animate-spin" /> : (isRegister ? "注册并开启" : "开启航程")}
          </button>
          
          <div className="text-center">
            <button 
              onClick={() => setIsRegister(!isRegister)}
              className="text-sm font-bold text-emerald-600 hover:underline"
            >
              {isRegister ? "已有账户？去登录" : "没有账户？去注册"}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function OnboardingView({ user, onComplete }: any) {
  const [persona, setPersona] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!persona) return;
    setLoading(true);
    try {
      await fetch("/api/user/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, persona })
      });
      onComplete(persona);
    } catch (e) {
      console.error(e);
      onComplete(persona);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center min-h-[80vh] max-w-md mx-auto text-center space-y-8">
      <div className="w-20 h-20 bg-emerald-100 text-emerald-500 rounded-3xl flex items-center justify-center mb-4">
        <Sparkles size={40} />
      </div>
      <h2 className="text-3xl font-bold tracking-tight">欢迎来到前程</h2>
      <p className="text-gray-500">为了给你提供更精准的建议，请用一句话描述你现在的状态或身份（例如：大三考研党、刚入职的前端开发、想转行的设计师等）。</p>
      
      <textarea 
        value={persona}
        onChange={e => setPersona(e.target.value)}
        placeholder="我是一名..."
        rows={3}
        className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none text-left"
      />
      
      <button 
        onClick={handleSubmit}
        disabled={!persona || loading}
        className="w-full py-4 bg-black text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {loading ? <Loader2 className="animate-spin" /> : "开启我的前程"}
      </button>
    </motion.div>
  );
}

const ALL_TRENDS = [
  { id: "t1", title: "小龙虾 Agent Skill 开发", category: "AI 智能体", users: 12453, match: 98, desc: "2026年最火爆的智能体技能开发，结合最新大模型API，让你的Agent具备强大的自动化处理能力。", context: "我想学习小龙虾 Agent Skill 开发，掌握最新的智能体构建技术。", previewPlan: ["1. Agent 基础架构与 API 接入", "2. 小龙虾 Skill 核心逻辑编写", "3. 多模态交互与部署上线"], previewResources: ["《Agent Skill 开发官方指南》", "GitHub: awesome-agent-skills"] },
  { id: "t2", title: "Gemini 3.1 Pro 高级提示词", category: "AI 技能", users: 8932, match: 95, desc: "掌握最新 Gemini 3.1 模型的 System Instruction 与 Few-shot 高级技巧，提升输出质量与稳定性。", context: "我想系统学习 Gemini 3.1 Pro 的高级提示词工程。", previewPlan: ["1. 基础 Prompt 结构解析", "2. 复杂逻辑与思维链 (CoT) 构建", "3. API 自动化调用实战"], previewResources: ["Google AI Studio 官方文档", "Prompt Engineering 进阶视频教程"] },
  { id: "t3", title: "Veo 3.1 视频生成实战", category: "AIGC", users: 5621, match: 88, desc: "学习使用 Veo 模型生成高质量 1080p 视频，掌握分镜设计与提示词控制技巧。", context: "我想学习 Veo 3.1 视频生成，掌握 AI 视频创作。", previewPlan: ["1. Veo 模型基础与参数解析", "2. 文本到视频的精准控制", "3. 图像转视频与长视频扩展"], previewResources: ["Veo 官方实战手册", "AIGC 视频创作者社区精选案例"] },
  { id: "t4", title: "Rust 语言全栈开发", category: "编程语言", users: 15420, match: 82, desc: "内存安全与高性能的代名词，学习使用 Rust 构建现代 Web 后端与 WebAssembly 前端。", context: "我想学习 Rust 语言，从基础到 Web 全栈开发。", previewPlan: ["1. Rust 所有权与生命周期", "2. Actix-Web 后端开发", "3. Yew 框架与 WASM 编译"], previewResources: ["《Rust 权威指南》", "Rust by Example"] },
  { id: "t5", title: "独立开发者出海指南", category: "商业变现", users: 23105, match: 90, desc: "从 0 到 1 构建你的 SaaS 产品，涵盖支付接入（Stripe）、多语言适配与海外营销策略。", context: "我想学习独立开发者出海，构建 SaaS 并实现盈利。", previewPlan: ["1. 产品定位与 MVP 构建", "2. Stripe 支付与订阅设计", "3. Product Hunt 发布与 SEO"], previewResources: ["Indie Hackers 社区精华", "Stripe 官方接入文档"] },
  { id: "t6", title: "鸿蒙 NEXT 原生应用开发", category: "移动开发", users: 45210, match: 85, desc: "掌握纯血鸿蒙 HarmonyOS NEXT 的 ArkTS 语言与声明式 UI 框架，抢占生态红利。", context: "我想学习鸿蒙 NEXT 原生应用开发，掌握 ArkTS。", previewPlan: ["1. ArkTS 语言基础", "2. 声明式 UI 布局与状态管理", "3. 原生能力接入与上架"], previewResources: ["HarmonyOS NEXT 官方文档", "鸿蒙开发者社区"] },
  { id: "t7", title: "AI 辅助 3D 建模", category: "设计", users: 3421, match: 78, desc: "结合生成式 AI 与传统 3D 软件，极速生成游戏资产与工业模型。", context: "我想学习 AI 辅助 3D 建模，提升建模效率。", previewPlan: ["1. AI 生成 3D 模型基础", "2. 拓扑优化与材质贴图", "3. 导入游戏引擎实战"], previewResources: ["AI 3D 建模工具官方教程", "ArtStation 精选案例"] },
  { id: "t8", title: "个人 IP 打造与自媒体运营", category: "个人成长", users: 89211, match: 92, desc: "在 AI 时代，个人品牌是你最好的护城河。学习全平台内容分发与粉丝增长策略。", context: "我想学习个人 IP 打造和自媒体运营。", previewPlan: ["1. 个人定位与内容规划", "2. 全平台分发与数据分析", "3. 粉丝增长与商业变现"], previewResources: ["自媒体运营实战手册", "爆款内容拆解指南"] }
];

function CommunityView({ user, tasks, onNewPlan, onSelectTask }: any) {
  const today = new Date().toISOString().split('T')[0];
  const todayTasks = Array.isArray(tasks) ? tasks.filter((t: any) => t.scheduled_date?.startsWith(today)) : [];

  const [displayedTrends, setDisplayedTrends] = useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    refreshTrends();
  }, [user?.persona]);

  const refreshTrends = async () => {
    setIsRefreshing(true);
    
    // If user has a persona, try to generate personalized trends
    if (user?.persona) {
      setIsGenerating(true);
      try {
        const personalized = await generatePersonalizedTrends(user.persona);
        if (personalized && personalized.length > 0) {
          setDisplayedTrends(personalized);
          setIsGenerating(false);
          setIsRefreshing(false);
          return;
        }
      } catch (error) {
        console.error("Failed to get personalized trends, falling back to defaults", error);
      }
      setIsGenerating(false);
    }

    // Fallback to defaults or if no persona
    setTimeout(() => {
      const shuffled = [...ALL_TRENDS].sort(() => 0.5 - Math.random());
      setDisplayedTrends(shuffled.slice(0, 3));
      setIsRefreshing(false);
    }, 300);
  };

  const handleNotInterested = (id: string) => {
    setDisplayedTrends(prev => {
      const currentIds = prev.map(t => t.id);
      const available = ALL_TRENDS.filter(t => !currentIds.includes(t.id));
      if (available.length === 0) return prev;
      const nextTrend = available[Math.floor(Math.random() * available.length)];
      return prev.map(t => t.id === id ? nextTrend : t);
    });
  };

  const updates = [
    { user: "A***", action: "完成了", target: "React 基础学习", time: "刚刚" },
    { user: "L***", action: "开启了新计划", target: "雅思 7.0 冲刺", time: "5分钟前" },
    { user: "M***", action: "连续打卡", target: "30 天", time: "12分钟前" }
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10 pb-20">
      <header>
        <h2 className="text-3xl font-bold tracking-tight mb-2">前程首页</h2>
        <p className="text-gray-500">发现 2026 年最前沿的学习趋势，开启你的下一个目标。</p>
      </header>

      <section>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold flex items-center gap-2"><Target size={24} /> 趋势与机会</h3>
          <button 
            onClick={refreshTrends}
            className="flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-black transition-colors"
          >
            <RefreshCw size={16} className={isRefreshing ? "animate-spin" : ""} />
            换一批
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[400px]">
          <AnimatePresence mode="popLayout">
            {isGenerating ? (
              <motion.div 
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="col-span-full flex flex-col items-center justify-center py-20 bg-white rounded-[2.5rem] border border-black/5"
              >
                <div className="relative mb-6">
                  <div className="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
                  <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-emerald-500 animate-pulse" size={24} />
                </div>
                <p className="font-bold text-lg mb-2">正在为你量身定制专属趋势...</p>
                <p className="text-gray-400 text-sm">AI 首席分析师正在扫描 2026 年最适合你的机会</p>
              </motion.div>
            ) : (
              displayedTrends.map((trend) => (
              <motion.div 
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                key={trend.id} 
                className="bg-white p-6 rounded-[2rem] border border-black/5 shadow-sm hover:border-emerald-500 transition-all group flex flex-col"
              >
                <div className="flex justify-between items-start mb-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 bg-emerald-50 px-2 py-1 rounded-full">{trend.category}</span>
                  <span className="text-[10px] text-gray-400 font-mono">{trend.users.toLocaleString()} 人在学</span>
                </div>
                <h4 className="font-bold text-lg mb-2">{trend.title}</h4>
                <p className="text-xs text-gray-500 mb-4 line-clamp-3 leading-relaxed">{trend.desc}</p>
                
                <div className="mb-6 space-y-3 flex-1">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2">学习路线预览</span>
                    <div className="space-y-2">
                      {trend.previewPlan.map((step: string, idx: number) => (
                        <div key={idx} className="flex items-center gap-3">
                          <div className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-bold flex items-center justify-center shrink-0 border border-emerald-100">
                            {idx + 1}
                          </div>
                          <span className="text-xs text-gray-600 line-clamp-1">{step}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">推荐资料</span>
                    <ul className="text-xs text-gray-600 space-y-1">
                      {trend.previewResources.map((res: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-1">
                          <BookOpen size={12} className="text-blue-500 mt-0.5 flex-shrink-0" />
                          <span className="line-clamp-1">{res}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                
                <div className="flex gap-2 mt-auto">
                  <button 
                    onClick={() => handleNotInterested(trend.id)} 
                    className="p-3 bg-gray-50 text-gray-400 rounded-xl hover:bg-red-50 hover:text-red-500 transition-all"
                    title="不感兴趣"
                  >
                    <ThumbsDown size={16} />
                  </button>
                  <button 
                    onClick={() => onNewPlan(trend.title, trend.context)} 
                    className="flex-1 py-3 bg-gray-50 text-black rounded-xl text-sm font-bold group-hover:bg-black group-hover:text-white transition-all flex items-center justify-center gap-2"
                  >
                    <ThumbsUp size={16} />
                    一键加入
                  </button>
                </div>
              </motion.div>
            )))}
          </AnimatePresence>
        </div>
      </section>

      <section>
        <h3 className="text-xl font-bold flex items-center gap-2 mb-6"><Users size={24} /> 实时动态</h3>
        <div className="bg-white rounded-[2.5rem] p-6 border border-black/5 shadow-sm space-y-4">
          {updates.map((update, i) => (
            <div key={i} className="flex items-center gap-4 p-3 hover:bg-gray-50 rounded-2xl transition-colors">
              <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-xs font-bold text-gray-500">
                {update.user[0]}
              </div>
              <div className="flex-1">
                <p className="text-sm"><span className="font-bold">{update.user}</span> {update.action} <span className="font-bold text-emerald-600">{update.target}</span></p>
                <p className="text-[10px] text-gray-400 mt-1">{update.time}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold flex items-center gap-2"><CheckCircle2 size={24} /> 我的今日任务</h3>
          <span className="text-xs font-bold text-gray-400 bg-gray-100 px-3 py-1 rounded-full">{todayTasks.length} 个事项</span>
        </div>
        <div className="space-y-3">
          {todayTasks.length > 0 ? (
            todayTasks.map((task: any) => (
              <div key={task.id} onClick={() => onSelectTask(task)} className="p-4 bg-white rounded-2xl border border-black/5 flex items-center justify-between cursor-pointer hover:border-emerald-500 transition-all">
                <div className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${task.status === 'completed' ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-gray-300'}`}>
                    {task.status === 'completed' && <CheckCircle2 size={12} />}
                  </div>
                  <span className={`font-medium text-sm ${task.status === 'completed' ? 'text-gray-400 line-through' : ''}`}>{task.name}</span>
                </div>
                <span className="text-[10px] font-mono text-gray-400">{task.duration_minutes}m</span>
              </div>
            ))
          ) : (
            <div className="p-8 bg-white rounded-[2rem] border border-dashed border-gray-200 text-center">
              <p className="text-gray-400 text-sm">今天还没有安排任务，去发现一些新目标吧！</p>
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}

function DashboardView({ user, goals, tasks, onToggleTask, onDeleteTask, onDeleteGoal, onNewPlan, onCheckin, plan, onSelectTask }: any) {
  const quotes = [
    "每一个不曾起舞的日子，都是对生命的辜负。",
    "前路漫漫，亦灿灿。",
    "博观而约取，厚积而薄发。",
    "书山有路勤为径，学海无涯苦作舟。",
    "不积跬步，无以至千里。",
    "自律给我自由。",
    "种一棵树最好的时间是十年前，其次是现在。"
  ];
  const [quote] = useState(quotes[Math.floor(Math.random() * quotes.length)]);
  const [goalToDelete, setGoalToDelete] = useState<number | null>(null);
  const [selectedGoalForRoadmap, setSelectedGoalForRoadmap] = useState<any | null>(null);
  const today = new Date().toISOString().split('T')[0];
  
  const todayTasks = tasks.filter((t: any) => t.scheduled_date?.startsWith(today));
  const upcomingTasks = tasks.filter((t: any) => t.scheduled_date?.split('T')[0] > today).sort((a: any, b: any) => a.scheduled_date.localeCompare(b.scheduled_date));

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10 pb-10">
      {goalToDelete !== null && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl"
          >
            <h3 className="text-xl font-bold mb-4">确认删除计划？</h3>
            <p className="text-gray-500 text-sm mb-8">删除后，该计划及其所有相关任务将被永久移除，无法恢复。</p>
            <div className="flex gap-4">
              <button 
                onClick={() => setGoalToDelete(null)}
                className="flex-1 py-4 bg-gray-100 text-gray-700 rounded-2xl font-bold hover:bg-gray-200 transition-all"
              >
                取消
              </button>
              <button 
                onClick={() => {
                  onDeleteGoal(goalToDelete);
                  setGoalToDelete(null);
                }}
                className="flex-1 py-4 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 transition-all shadow-lg shadow-red-500/30"
              >
                确认删除
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {selectedGoalForRoadmap && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-6 overflow-y-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-[2.5rem] p-8 max-w-2xl w-full shadow-2xl my-8 relative"
          >
            <button 
              onClick={() => setSelectedGoalForRoadmap(null)}
              className="absolute top-6 right-6 p-2 text-gray-400 hover:text-black"
            >
              <X size={24} />
            </button>
            
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
                  <BookOpen size={24} />
                </div>
                <div>
                  <h3 className="text-2xl font-bold">{selectedGoalForRoadmap.name}</h3>
                  <p className="text-gray-400 text-sm">AI 深度解读学习路线图</p>
                </div>
              </div>
            </div>

            <div className="space-y-8 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
              {selectedGoalForRoadmap.roadmap_json ? (
                <div className="space-y-8 relative before:absolute before:left-5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-100">
                  {JSON.parse(selectedGoalForRoadmap.roadmap_json).map((phase: any, i: number) => (
                    <div key={i} className="relative pl-12">
                      <div className="absolute left-0 top-0 w-10 h-10 rounded-full border-4 border-white bg-black text-white font-bold text-xs shadow-sm flex items-center justify-center z-10">
                        {i + 1}
                      </div>
                      <div className="bg-gray-50 p-6 rounded-[2rem] border border-black/5 hover:border-emerald-500/30 transition-all">
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="font-bold text-base tracking-tight">{phase.phase}</h5>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 bg-emerald-100 px-3 py-1 rounded-full">{phase.duration}</span>
                        </div>
                        <p className="text-sm text-gray-500 leading-relaxed">{phase.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
                  <p className="text-gray-400 text-sm">该计划为简单提醒模式，暂无 AI 深度路线图。</p>
                </div>
              )}

              {selectedGoalForRoadmap.resources_json && JSON.parse(selectedGoalForRoadmap.resources_json).length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-4">推荐资源</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {JSON.parse(selectedGoalForRoadmap.resources_json).map((res: any, i: number) => (
                      <a key={i} href={res.url} target="_blank" rel="noreferrer" className="p-4 bg-white rounded-2xl border border-black/5 hover:border-emerald-500 transition-all flex items-center justify-between group">
                        <div>
                          <p className="font-bold text-xs mb-1">{res.name}</p>
                          <p className="text-[9px] text-gray-400">{res.type || '资源'}</p>
                        </div>
                        <ExternalLink size={12} className="text-gray-300 group-hover:text-emerald-500" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button 
              onClick={() => setSelectedGoalForRoadmap(null)}
              className="w-full mt-10 py-4 bg-black text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all"
            >
              返回进度
            </button>
          </motion.div>
        </div>
      )}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">早安，{user?.username}</h2>
          <p className="text-gray-500 flex items-center gap-2 text-sm">
            <Sparkles size={16} className="text-emerald-500" />
            {quote}
          </p>
        </div>
        <div className="flex gap-3">
          <button onClick={onCheckin} className="px-6 py-3 bg-white border border-black/10 text-black rounded-full text-sm font-bold flex items-center gap-2 hover:bg-gray-50 transition-all active:scale-95">
            <Sparkles size={18} className="text-emerald-500" /> AI 诊断
          </button>
          <button onClick={onNewPlan} className="px-6 py-3 bg-black text-white rounded-full text-sm font-bold flex items-center gap-2 hover:shadow-lg transition-all active:scale-95">
            <Plus size={18} /> 新计划
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-10">
          {plan && (
            <section className="bg-emerald-50 p-8 rounded-[2.5rem] border border-emerald-100 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-100/50 rounded-full -mr-16 -mt-16 blur-3xl" />
              <h3 className="text-emerald-800 font-bold mb-4 flex items-center gap-2 relative z-10">
                <Sparkles size={20} /> AI 首席管家今日建议
              </h3>
              <p className="text-emerald-700 text-sm leading-relaxed mb-6 relative z-10">{plan.ceoMessage}</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
                {plan.actionList.highPriority.slice(0, 2).map((task: any, i: number) => (
                  <div 
                    key={i} 
                    onClick={() => onSelectTask(task)}
                    className="bg-white/80 backdrop-blur-sm p-4 rounded-2xl border border-emerald-200/50 cursor-pointer hover:border-emerald-500 transition-all"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">核心</span>
                      <span className="text-[10px] font-mono text-gray-400">{task.duration}m</span>
                    </div>
                    <p className="font-bold text-sm mb-2">{task.name}</p>
                    {task.resource && (
                      <div className="flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                        <ExternalLink size={10} /> {task.resource.name}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-6 flex items-center gap-2">
              <Zap size={14} className="text-amber-500" /> 今日关键任务
            </h3>
            <div className="space-y-4">
              {todayTasks.length > 0 ? todayTasks.map((task: any) => (
                <TaskItem 
                  key={task.id} 
                  task={task} 
                  onToggleTask={onToggleTask} 
                  onDeleteTask={onDeleteTask} 
                  onClick={() => onSelectTask(task)}
                />
              )) : (
                <div className="bg-white p-10 rounded-3xl border border-dashed border-gray-200 text-center">
                  <p className="text-gray-400 text-sm italic">今日暂无任务，休息一下或看看接下来的安排吧！</p>
                </div>
              )}
            </div>
          </section>

          {upcomingTasks.length > 0 && (
            <section>
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-6 flex items-center gap-2">
                <CalendarIcon size={14} className="text-blue-500" /> 即将到来
              </h3>
              <div className="space-y-4">
                {upcomingTasks.slice(0, 5).map((task: any) => (
                  <TaskItem 
                    key={task.id} 
                    task={task} 
                    onToggleTask={onToggleTask} 
                    onDeleteTask={onDeleteTask} 
                    onClick={() => onSelectTask(task)}
                    showDate 
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="space-y-8">
          <section>
            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-6">正在进行的计划</h3>
            <div className="space-y-4">
              {goals.length > 0 ? goals.map((goal: any) => (
                <div 
                  key={goal.id} 
                  onClick={() => setSelectedGoalForRoadmap(goal)}
                  className="bg-white p-5 rounded-3xl border border-black/5 shadow-sm group relative hover:shadow-md transition-all cursor-pointer hover:border-emerald-500/30"
                >
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setGoalToDelete(goal.id);
                    }}
                    className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100 transition-all"
                  >
                    <Trash2 size={16} />
                  </button>
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center">
                      <BookOpen size={20} />
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {goal.category && (
                        <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full">{goal.category}</span>
                      )}
                    </div>
                  </div>
                  <h4 className="font-bold mb-1 text-sm">{goal.name}</h4>
                  <p className="text-[10px] text-gray-400 mb-4">截止: {goal.deadline}</p>
                  <div className="flex items-center gap-2 mb-4">
                    {goal.is_ai_interpreted === 1 ? (
                      <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">AI 深度解读</span>
                    ) : (
                      <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">简单提醒</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[9px] text-gray-400 font-bold group-hover:text-emerald-600 transition-colors">
                    <Sparkles size={10} /> 点击查看路线图
                  </div>
                </div>
              )) : (
                <div className="text-center py-10 bg-white rounded-3xl border border-dashed border-gray-200">
                  <p className="text-xs text-gray-400">暂无进行中的计划</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </motion.div>
  );
}

function TaskItem({ task, onToggleTask, onDeleteTask, showDate, onClick }: any) {
  const isDeadline = task.name.includes("🚩");
  
  return (
    <div 
      onClick={onClick}
      className={`bg-white p-5 rounded-3xl border shadow-sm flex items-center justify-between group transition-all cursor-pointer ${isDeadline ? "border-red-200 bg-red-50/30 hover:border-red-500" : "border-black/5 hover:border-emerald-500/30"}`}
    >
      <div className="flex items-center gap-4">
        <button 
          onClick={(e) => {
            e.stopPropagation();
            onToggleTask(task.id, task.status);
          }}
          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${task.status === "completed" ? "bg-emerald-500 border-emerald-500 text-white" : isDeadline ? "border-red-300" : "border-gray-200"}`}
        >
          {task.status === "completed" && <CheckCircle2 size={14} />}
        </button>
        <div>
          <h4 className={`font-semibold text-sm ${task.status === "completed" ? "line-through text-gray-400" : isDeadline ? "text-red-700" : ""}`}>{task.name}</h4>
          <div className="flex items-center gap-3 mt-1">
            <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider">{task.duration_minutes}m</span>
            {showDate && <span className="text-[10px] text-blue-500 font-bold">{task.scheduled_date?.replace('T', ' ')}</span>}
            {task.is_simple === 1 && <span className="text-[10px] bg-blue-50 text-blue-500 px-2 py-0.5 rounded-full font-bold">简单任务</span>}
            {isDeadline && <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-bold">截止提醒</span>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button 
          onClick={(e) => {
            e.stopPropagation();
            onDeleteTask(task.id);
          }} 
          className="p-2 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
        >
          <Trash2 size={16} />
        </button>
        <ChevronRight size={18} className="text-gray-300 group-hover:text-black transition-colors" />
      </div>
    </div>
  );
}

function SetupWizard({ step, data, setData, onNext, onBack, onSubmit, loading, result, onFinish, onSelectTask }: any) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto">
      <div className="mb-12 flex items-center justify-between">
        <h2 className="text-3xl font-bold tracking-tight">设立新计划</h2>
        <div className="flex gap-2">
          {[1, 2].map(s => (
            <div key={s} className={`w-8 h-1.5 rounded-full transition-all ${step >= s ? "bg-black" : "bg-gray-200"}`} />
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] p-8 md:p-12 shadow-sm border border-black/5">
        {step === 1 && (
          <div className="space-y-8">
            <div>
              <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">你的目标是什么？</label>
              <input 
                type="text" 
                value={data.name}
                onChange={e => setData({ ...data, name: e.target.value })}
                placeholder="例如：雅思 7.0 备考 / 学习 React / 每天背 50 个单词"
                className="w-full p-4 text-lg bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">目标截止日期</label>
                <input 
                  type="date" 
                  value={data.deadline}
                  onChange={e => setData({ ...data, deadline: e.target.value })}
                  className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">每天可用时间 (分钟)</label>
                <input 
                  type="number" 
                  value={data.daily_time_minutes}
                  onChange={e => setData({ ...data, daily_time_minutes: parseInt(e.target.value) })}
                  placeholder="例如：60"
                  className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3 block">补充信息 (AI 将根据此信息进行深度解读)</label>
              <textarea 
                value={data.context}
                onChange={e => setData({ ...data, context: e.target.value })}
                placeholder="例如：我目前在职，只有晚上有空；或者我希望重点练习口语..."
                rows={3}
                className="w-full p-4 bg-gray-50 border border-black/5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none"
              />
            </div>

            <button 
              onClick={onSubmit} 
              disabled={loading || !data.name || !data.deadline} 
              className="w-full py-4 bg-black text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="animate-spin" /> : <Sparkles size={20} />}
              AI 懂你 (生成专属计划)
            </button>
          </div>
        )}

        {step === 2 && result && (
          <div className="space-y-8">
            <div className="p-6 bg-emerald-50 rounded-3xl border border-emerald-100">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-emerald-800 flex items-center gap-2">
                  <Sparkles size={18} /> AI 战略分析
                </h4>
                {result.category && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-1 rounded-full">
                    {result.category}
                  </span>
                )}
              </div>
              <p className="text-sm text-emerald-700 leading-relaxed">{result.analysis}</p>
            </div>

            {result.roadmap && result.roadmap.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-4">学习路线图 (Roadmap)</h4>
                <div className="space-y-8 relative before:absolute before:left-5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-100">
                  {result.roadmap.map((phase: any, i: number) => (
                    <div key={i} className="relative pl-12">
                      <div className="absolute left-0 top-0 w-10 h-10 rounded-full border-4 border-white bg-black text-white font-bold text-xs shadow-sm flex items-center justify-center z-10">
                        {i + 1}
                      </div>
                      <div className="bg-white p-6 rounded-[2rem] border border-black/5 shadow-sm hover:border-emerald-500/30 transition-all">
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="font-bold text-base tracking-tight">{phase.phase}</h5>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">{phase.duration}</span>
                        </div>
                        <p className="text-sm text-gray-500 leading-relaxed">{phase.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-4">推荐补给包 (资源推荐)</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.recommendations && result.recommendations.length > 0 ? result.recommendations.map((res: any, i: number) => (
                  <a key={i} href={res.url} target="_blank" rel="noreferrer" className="p-4 bg-gray-50 rounded-2xl border border-black/5 hover:border-emerald-500 transition-all group">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold bg-white px-2 py-1 rounded-full text-gray-500">{res.type || '资源'}</span>
                      <ExternalLink size={12} className="text-gray-300 group-hover:text-emerald-500" />
                    </div>
                    <p className="font-bold text-sm mb-1">{res.name}</p>
                    <p className="text-[10px] text-gray-400 leading-tight">{res.reason}</p>
                  </a>
                )) : (
                  <div className="col-span-2 p-4 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-center">
                    <p className="text-xs text-gray-400">AI 未能找到合适的资源，您可以稍后在详情中查看</p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-4">AI 学习路径 (初步计划)</h4>
              <div className="space-y-3">
                {result.initialTasks && result.initialTasks.map((task: any, i: number) => (
                  <div 
                    key={i} 
                    onClick={() => onSelectTask(task)}
                    className="flex items-center justify-between p-4 bg-white rounded-2xl border border-black/5 cursor-pointer hover:border-emerald-500 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-[10px] font-bold">
                        {i + 1}
                      </div>
                      <div>
                        <p className="font-bold text-sm">{task.name}</p>
                        <p className="text-[10px] text-gray-400">{task.date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-gray-400">{task.duration}m</span>
                      <ChevronRight size={14} className="text-gray-300" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button onClick={onFinish} className="w-full py-4 bg-black text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all">开启计划</button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function CalendarView({ selectedDate, setSelectedDate, tasks, onToggleTask, onDeleteTask, onSelectTask }: any) {
  const [monthOffset, setMonthOffset] = useState(0);
  
  // Generate dates for the current view (all days of the month)
  const dates = [];
  const baseDate = new Date();
  baseDate.setMonth(baseDate.getMonth() + monthOffset);
  
  const firstDay = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  const lastDay = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0);
  
  for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
    dates.push(new Date(d).toISOString().split('T')[0]);
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10 pb-20">
      <header>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">任务日历</h2>
            <p className="text-gray-400 text-sm font-bold mt-1">
              {baseDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setMonthOffset(monthOffset - 1)} className="p-2 bg-white border border-black/5 rounded-xl hover:bg-gray-50"><ChevronLeft size={20} /></button>
            <button onClick={() => setMonthOffset(0)} className="px-4 py-2 bg-white border border-black/5 rounded-xl text-xs font-bold">本月</button>
            <button onClick={() => setMonthOffset(monthOffset + 1)} className="p-2 bg-white border border-black/5 rounded-xl hover:bg-gray-50"><ChevronRight size={20} /></button>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-6 no-scrollbar px-1">
          {dates.map(date => {
            const d = new Date(date);
            const isSelected = date === selectedDate;
            const isToday = date === new Date().toISOString().split('T')[0];
            const hasTasks = tasks.some((t: any) => t.scheduled_date?.startsWith(date));
            
            return (
              <button 
                key={date}
                onClick={() => setSelectedDate(date)}
                className={`flex-shrink-0 w-16 h-20 rounded-2xl flex flex-col items-center justify-center transition-all relative ${isSelected ? "bg-black text-white shadow-lg scale-105" : "bg-white text-gray-400 border border-black/5 hover:border-gray-300"}`}
              >
                <span className="text-[9px] font-bold uppercase mb-1">{d.toLocaleDateString('zh-CN', { weekday: 'short' })}</span>
                <span className="text-xl font-mono font-bold">{d.getDate()}</span>
                {hasTasks && !isSelected && <div className="absolute bottom-2 w-1 h-1 bg-emerald-500 rounded-full" />}
                {isToday && !isSelected && <div className="absolute top-2 right-2 w-1.5 h-1.5 bg-blue-500 rounded-full" />}
              </button>
            );
          })}
        </div>
      </header>

      <section>
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-xl font-bold">{selectedDate === new Date().toISOString().split('T')[0] ? "今日任务" : `${selectedDate} 任务`}</h3>
          <span className="text-xs font-bold text-gray-400 bg-gray-100 px-3 py-1 rounded-full">{tasks.filter((t: any) => t.scheduled_date?.startsWith(selectedDate)).length} 个事项</span>
        </div>
        <div className="space-y-4">
          {tasks.filter((t: any) => t.scheduled_date?.startsWith(selectedDate)).length > 0 ? (
            tasks.filter((t: any) => t.scheduled_date?.startsWith(selectedDate)).map((task: any) => (
              <TaskItem 
                key={task.id} 
                task={task} 
                onToggleTask={onToggleTask} 
                onDeleteTask={onDeleteTask} 
                onClick={() => onSelectTask(task)}
              />
            ))
          ) : (
            <div className="bg-white p-12 rounded-3xl border border-dashed border-gray-200 text-center">
              <p className="text-gray-400 text-sm italic">该日暂无任务安排</p>
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}

function ProfileView({ user, stats, onLogout }: any) {
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<{ role: string; text: string }[]>([
    { role: "ai", text: `你好呀 ${user?.username}！我是你的 AI 学习管家。今天感觉怎么样？无论遇到什么困难，我都会在这里陪着你哦。` }
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  const handleChat = async () => {
    if (!chatInput || chatLoading) return;
    const userMsg = { role: "user", text: chatInput };
    const newHistory = [...chatHistory, userMsg];
    setChatHistory(newHistory);
    setChatInput("");
    setChatLoading(true);
    
    try {
      const aiResponse = await chatWithAI(chatInput, chatHistory);
      setChatHistory(prev => [...prev, { role: "ai", text: aiResponse }]);
    } catch (e) {
      console.error(e);
      setChatHistory(prev => [...prev, { role: "ai", text: "抱歉，我现在连接不到大脑，请稍后再试。" }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10 pb-20">
      <header className="flex items-center gap-6">
        <div className="w-24 h-24 bg-black rounded-[2rem] flex items-center justify-center text-white text-4xl font-bold">
          {user?.username[0].toUpperCase()}
        </div>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{user?.username}</h2>
          <p className="text-gray-500">前程高级会员</p>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-8">
          <section className="bg-white p-8 rounded-[2.5rem] border border-black/5 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-8">成就统计</h3>
            <div className="grid grid-cols-2 gap-6">
              <div className="text-center p-6 bg-gray-50 rounded-3xl">
                <Trophy size={32} className="mx-auto mb-4 text-amber-500" />
                <p className="text-3xl font-mono font-bold">{stats.completedTasks}</p>
                <p className="text-[10px] font-bold text-gray-400 uppercase mt-1">已完成任务</p>
              </div>
              <div className="text-center p-6 bg-gray-50 rounded-3xl">
                <Sparkles size={32} className="mx-auto mb-4 text-emerald-500" />
                <p className="text-3xl font-mono font-bold">{stats.activeGoals}</p>
                <p className="text-[10px] font-bold text-gray-400 uppercase mt-1">进行中计划</p>
              </div>
            </div>
          </section>

          <section className="bg-black text-white p-8 rounded-[2.5rem] shadow-xl">
            <h3 className="text-xs font-bold uppercase tracking-widest opacity-50 mb-6">CEO 寄语</h3>
            <p className="text-xl font-medium leading-relaxed italic">
              "前路漫漫，亦灿灿。每一个细小的努力，都在为你通往梦想的道路铺砖。加油，你是最棒的！"
            </p>
          </section>
          
          <button onClick={onLogout} className="w-full py-4 border border-red-100 text-red-500 rounded-2xl font-bold hover:bg-red-50 transition-all">退出登录</button>
        </div>

        <section className="bg-white rounded-[2.5rem] border border-black/5 shadow-sm flex flex-col h-[600px]">
          <div className="p-6 border-b border-black/5 flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white">
              <MessageSquare size={20} />
            </div>
            <div>
              <h4 className="font-bold text-sm">AI 陪伴助手</h4>
              <p className="text-[10px] text-emerald-500 font-bold uppercase">在线</p>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
            {chatHistory.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] p-4 rounded-2xl text-sm ${msg.role === "user" ? "bg-black text-white rounded-tr-none" : "bg-gray-100 text-gray-800 rounded-tl-none"}`}>
                  {msg.text}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 p-4 rounded-2xl rounded-tl-none">
                  <Loader2 className="animate-spin text-gray-400" size={16} />
                </div>
              </div>
            )}
          </div>

          <div className="p-6 border-t border-black/5 flex gap-3">
            <input 
              type="text" 
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleChat()}
              placeholder="和 AI 聊聊你的心情..."
              className="flex-1 bg-gray-50 border border-black/5 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <button onClick={handleChat} disabled={chatLoading} className="p-3 bg-black text-white rounded-2xl hover:bg-zinc-800 transition-all disabled:opacity-50">
              <ArrowRight size={20} />
            </button>
          </div>
        </section>
      </div>
    </motion.div>
  );
}

