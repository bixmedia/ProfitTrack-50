import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity, BarChart3, Check, ChevronDown, CircleHelp, Crown,
  LogIn, LogOut, Plus, ShieldCheck, Target, Wallet
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./supabase";

type Trade = { id: string; tradeNo: number; pnl: number; lot: number };
type Attempt = {
  id: string;
  attemptNo: number;
  trades: Trade[];
  startBalance: number;
  status: "active" | "failed" | "passed";
};
type Stage = {
  id: string;
  stageNo: number;
  attempts: Attempt[];
  status: "locked" | "active" | "passed" | "failed";
};
type Run = {
  id: string;
  initialBalance: number;
  currentBalance: number;
  status: "active" | "completed" | "failed" | "cancelled";
  createdAt: string;
  stages: Stage[];
};

const money = (n: number) =>
  n.toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const oldStageTitles = [
  "Старт",
  "Разгон",
  "Уверенность",
  "Мастерство",
  "Финал"
];

const stageGroups = [
  "Беляши",
  "Маршрутка",
  "Стройка",
  "Зарплата",
  "Путешествия",
  "Бизнес",
  "Победа"
];

function getStageTitle(stageNo: number, totalStages: number) {
  if (totalStages === 5) {
    return oldStageTitles[stageNo - 1] ?? `Этап ${stageNo}`;
  }

  return stageGroups[Math.floor((stageNo - 1) / 5)] ?? `Этап ${stageNo}`;
}
function getPassedStagePercent(stage: Stage): number | null {
  const passedAttempt = stage.attempts.find(
    attempt => attempt.status === "passed"
  );

  if (!passedAttempt || passedAttempt.startBalance <= 0) {
    return null;
  }

  const net = passedAttempt.trades.reduce(
    (sum, trade) => sum + trade.pnl,
    0
  );

  return (net / passedAttempt.startBalance) * 100;
}

function mapRun(row: any): Run {
  const stages: Stage[] = (row.stage_progress ?? [])
    .map((s: any) => ({
      id: s.id,
      stageNo: Number(s.stage_no),
      status: s.status,
      attempts: (s.attempts ?? [])
        .map((a: any) => ({
          id: a.id,
          attemptNo: Number(a.attempt_no),
          startBalance: Number(a.start_balance),
          status: a.status,
          trades: (a.trades ?? [])
            .map((t: any) => ({
              id: t.id,
              tradeNo: Number(t.trade_no),
              pnl: Number(t.pnl),
              lot: Number(t.closed_lot)
            }))
            .sort((x: Trade, y: Trade) => x.tradeNo - y.tradeNo)
        }))
        .sort((x: Attempt, y: Attempt) => x.attemptNo - y.attemptNo)
    }))
    .sort((x: Stage, y: Stage) => x.stageNo - y.stageNo);

  return {
    id: row.id,
    initialBalance: Number(row.initial_balance),
    currentBalance: Number(row.current_balance),
    status: row.status,
    createdAt: row.created_at,
    stages
  };
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [selectedStage, setSelectedStage] = useState(0);
  const [initialBalance, setInitialBalance] = useState("");
  const [pnl, setPnl] = useState("");
  const [lot, setLot] = useState("0.01");
  const [instrument, setInstrument] = useState("EUR/USD");
  const [showSetup, setShowSetup] = useState(false);
  const [notice, setNotice] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());

useEffect(() => {
  const timer = window.setInterval(() => {
    setNow(Date.now());
  }, 1000);

  return () => window.clearInterval(timer);
}, []);

  const activeRun = runs.find(r => r.status === "active") ?? null;
  const displayedRun = activeRun ?? runs[0] ?? null;

  const activeStageIndex = activeRun
    ? Math.max(0, activeRun.stages.findIndex(s => s.status === "active"))
    : 0;

  const stage = displayedRun?.stages[selectedStage] ?? null;
  const startedAt = activeRun
  ? new Date(activeRun.createdAt)
  : null;

const elapsedSeconds = startedAt
  ? Math.max(0, Math.floor((now - startedAt.getTime()) / 1000))
  : 0;

const elapsedDays = Math.floor(elapsedSeconds / 86400);
const elapsedHours = Math.floor((elapsedSeconds % 86400) / 3600);
const elapsedMinutes = Math.floor((elapsedSeconds % 3600) / 60);
const elapsedRemainingSeconds = elapsedSeconds % 60;

const clockText = new Date(now).toLocaleTimeString("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

const startedText = startedAt
  ? startedAt.toLocaleString("ru-RU")
  : "";
  const attempt =
    stage?.attempts.find(a => a.status === "active") ??
    stage?.attempts[stage.attempts.length - 1] ??
    null;

    const trades = attempt?.trades ?? [];

  // Чистая прибыль или убыток
  const net = trades.reduce((sum, t) => sum + t.pnl, 0);

  // Цель этапа — 2% от начального баланса попытки
  const target = (attempt?.startBalance ?? 0) * 0.02;

  // Процент выполнения с учётом убытков
  const progress = target > 0
    ? (net / target) * 100
    : 0;

  // Точный результат в процентах от баланса попытки
  const resultPercent = (attempt?.startBalance ?? 0) > 0
    ? (net / (attempt?.startBalance ?? 1)) * 100
    : 0;

  const currentTrade = trades.length + 1;
  const canTrade =
    Boolean(user) &&
    Boolean(activeRun) &&
    stage?.status === "active" &&
    attempt?.status === "active" &&
    currentTrade <= 50;

  const completedStages =
    displayedRun?.stages.filter(s => s.status === "passed").length ?? 0;

  const allTrades =
    displayedRun?.stages.reduce(
      (sum, s) =>
        sum + s.attempts.reduce((a, x) => a + x.trades.length, 0),
      0
    ) ?? 0;

  const history = useMemo(() => {
    return runs.flatMap(run =>
      run.stages.flatMap(s =>
        s.attempts.flatMap(a =>
          a.trades.map(t => ({
            runId: run.id,
            date: run.createdAt,
            stage: s.stageNo,
            attempt: a.attemptNo,
            trade: t.tradeNo,
            pnl: t.pnl,
            lot: t.lot
          }))
        )
      )
    );
  }, [runs]);

  async function loadRuns(userId: string) {
    if (!supabase) return;

    const { data, error } = await supabase
      .from("challenge_runs")
      .select(`
        id,
        initial_balance,
        current_balance,
        status,
        created_at,
        stage_progress (
          id,
          stage_no,
          status,
          attempts (
            id,
            attempt_no,
            start_balance,
            status,
            trades (
              id,
              trade_no,
              pnl,
              closed_lot
            )
          )
        )
      `)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      setNotice("Не удалось загрузить историю: " + error.message);
      return;
    }

    const mapped = (data ?? []).map(mapRun);
    setRuns(mapped);

    const current = mapped.find(r => r.status === "active");
    if (current) {
      const index = current.stages.findIndex(s => s.status === "active");
      setSelectedStage(index >= 0 ? index : 0);
    } else {
      setSelectedStage(0);
    }
  }

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let alive = true;

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;

      if (error) setNotice(error.message);

      const currentUser = data.session?.user ?? null;
      setUser(currentUser);

      if (currentUser) {
        await loadRuns(currentUser.id);
      }

      if (alive) setAuthReady(true);
    });

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, session) => {
        const currentUser = session?.user ?? null;
        setUser(currentUser);

        if (currentUser) {
          void loadRuns(currentUser.id);
        } else {
          setRuns([]);
          setSelectedStage(0);
        }
      });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn() {
    if (!supabase) {
      setNotice("Supabase ещё не настроен. Проверьте настройки проекта.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/ProfitTrack-50/"
      }
    });

    if (error) {
      setNotice("Ошибка входа: " + error.message);
      setLoading(false);
    }
  }

  async function signOut() {
    if (!supabase) return;

    setLoading(true);
    const { error } = await supabase.auth.signOut();

    if (error) setNotice(error.message);

    setUser(null);
    setRuns([]);
    setLoading(false);
  }

    async function cancelEmptyChallenge() {
    if (!supabase || !user || !activeRun) return;

    if (allTrades > 0) {
      setNotice("Нельзя отменить испытание, в котором уже есть сделки.");
      return;
    }

    const confirmed = window.confirm(
      `Отменить пустое испытание с балансом $${money(activeRun.initialBalance)}? История останется сохранённой.`
    );

    if (!confirmed) return;

    setLoading(true);
    setNotice("");

    const { error } = await supabase.rpc("cancel_empty_challenge");

    if (error) {
      setNotice("Не удалось отменить испытание: " + error.message);
      setLoading(false);
      return;
    }

    await loadRuns(user.id);
    setInitialBalance("");
    setNotice("Пустое испытание отменено. Теперь можно ввести другой баланс.");
    setLoading(false);
    }
  async function startChallenge(e: FormEvent) {
    e.preventDefault();

    if (!supabase || !user) {
      setNotice("Сначала войдите через Google.");
      return;
    }

    const amount = Number(initialBalance.replace(",", "."));

    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice("Введите корректный начальный баланс больше нуля.");
      return;
    }

    if (activeRun) {
      setNotice("У вас уже есть активное испытание.");
      return;
    }

    setLoading(true);
    setNotice("");

    const { data, error } = await supabase.rpc(
      "start_new_challenge",
      { p_initial_balance: amount }
    );

    if (error) {
      setNotice("Не удалось начать испытание: " + error.message);
      setLoading(false);
      return;
    }

    await loadRuns(user.id);
    setSelectedStage(0);
    setInitialBalance("");
    setNotice("Новое испытание успешно начато!");
        setLoading(false);
  }

  async function cancelChallenge() {
    if (!supabase || !user || !activeRun) {
      setNotice("Активное испытание не найдено.");
      return;
    }

    const confirmed = window.confirm(
      "Отменить текущее испытание? Все сделки и результаты сохранятся в истории."
    );

    if (!confirmed) return;

    setLoading(true);
    setNotice("");

    const { error } = await supabase.rpc("cancel_empty_challenge");

    if (error) {
      setNotice("Не удалось отменить испытание: " + error.message);
      setLoading(false);
      return;
    }

    await loadRuns(user.id);
    setSelectedStage(0);
    setNotice("Испытание отменено. История и сделки сохранены.");
    setLoading(false);
  }

  async function saveTrade(e: FormEvent) {
    e.preventDefault();

    if (!supabase || !user || !activeRun || !attempt || !canTrade) {
      setNotice("Для записи сделки требуется активное испытание и вход через Google.");
      return;
    }

    const p = Number(pnl.replace(",", "."));
    const l = Number(lot.replace(",", "."));

    if (!Number.isFinite(p) || !Number.isFinite(l) || l <= 0) {
      setNotice("Проверьте прибыль/убыток и размер лота.");
      return;
    }

    if (currentTrade > 50) {
      setNotice("В этой попытке уже достигнут лимит 50 сделок.");
      return;
    }

    setLoading(true);
    setNotice("");

    const { data, error } = await supabase.rpc(
      "save_challenge_trade",
      {
        p_attempt_id: attempt.id,
        p_pnl: p,
        p_closed_lot: l
      }
    );

    if (error) {
      setNotice("Не удалось сохранить сделку: " + error.message);
      setLoading(false);
      return;
    }

    await loadRuns(user.id);

    const result = Array.isArray(data) ? data[0] : data;

    if (result?.run_status === "completed") {
      setNotice("Поздравляем! Все 35 этапов пройдены. История сохранена.");
    } else if (result?.run_status === "failed") {
      setNotice("Испытание завершено. Все попытки исчерпаны. История сохранена.");
    } else if (result?.passed) {
      setNotice("Этап пройден! Следующий этап открыт.");
    } else if (result?.next_attempt) {
      setNotice("Попытка завершена. Начинается следующая попытка.");
    } else {
      setNotice("Сделка успешно сохранена.");
    }

    setPnl("");
    setLot("0.01");
    setLoading(false);
  }

  const hasHistory = history.length > 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark"><Activity size={21} /></span>
          <span>
            PROFIT<span className="gold">TRACK</span>
            <small>50 · ТОРГОВЫЙ ДНЕВНИК</small>
          </span>
        </a>

        <div className="top-actions">
          <span className="secure"><ShieldCheck size={15} /> Личный журнал</span>
          {user ? (
            <button className="ghost-btn" onClick={signOut} disabled={loading}>
              <LogOut size={16} /> Выйти
            </button>
          ) : (
            <button className="login-btn" onClick={signIn} disabled={loading}>
              <LogIn size={16} /> Войти через Google
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="welcome">
          <div>
            <div className="eyebrow">ВАША ТОРГОВАЯ ДИСЦИПЛИНА</div>
            <h1>Путь к <span>результату.</span></h1>
            <p>35 этапов в 7 группах. До трёх попыток на каждом. Пятьдесят сделок в попытке.</p>
          </div>
          <div className="balance-card">
            <span>ТЕКУЩИЙ БАЛАНС</span>
            <strong>${money(displayedRun?.currentBalance ?? 0)}</strong>
            <small><Wallet size={14} /> Баланс испытания</small>
          </div>
        </section>
        <section className="time-panel">
          <div>
            <span>ТЕКУЩЕЕ ВРЕМЯ</span>
            <strong>{clockText}</strong>
          </div>

          {activeRun && (
            <>
              <div>
                <span>НАЧАЛО ИСПЫТАНИЯ</span>
                <strong>
                  {new Date(activeRun.createdAt).toLocaleString("ru-RU")}
                </strong>
              </div>

              <div>
                <span>ПРОШЛО ВРЕМЕНИ</span>
                <strong>
                  {elapsedDays} дн. {elapsedHours} ч. {elapsedMinutes} мин. {elapsedRemainingSeconds} сек.
                </strong>
              </div>
            </>
          )}
        </section>

        {!isSupabaseConfigured && (
          <section className="settings-panel">
            <strong>Supabase не подключён.</strong>
            <p className="muted">
              Проверьте переменные VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY
              в настройках сборки GitHub.
            </p>
          </section>
        )}

        <section className="stats-grid">
          <div className="stat-card">
            <span>ПРОЙДЕНО ЭТАПОВ</span>
            <strong>{completedStages}<i>/35</i></strong>
            <div className="stat-foot"><Crown size={14} /> Каждый шаг имеет значение</div>
          </div>
          <div className="stat-card">
            <span>СДЕЛОК В ИСПЫТАНИИ</span>
            <strong>{allTrades}<i>/5250</i></strong>
            <div className="stat-foot"><BarChart3 size={14} /> До 150 сделок на этап</div>
          </div>
          <div className="stat-card">
            <span>ЦЕЛЬ ТЕКУЩЕГО ЭТАПА</span>
            <strong>+2.00%</strong>
            <div className="stat-foot"><Target size={14} /> От баланса начала попытки</div>
          </div>
        </section>

        {!authReady && (
          <section className="settings-panel">
            <p className="muted">Проверяем авторизацию...</p>
          </section>
        )}

        {authReady && !user && (
          <section className="settings-panel">
            <div className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</div>
            <h2>Войдите через Google</h2>
            <p className="muted">
              Вход необходим для сохранения сделок и истории испытаний
              в вашем личном аккаунте.
            </p>
            <button className="login-btn" onClick={signIn} disabled={loading}>
              <LogIn size={16} /> Войти через Google
            </button>
          </section>
        )}

        {user && !activeRun && (
          <section className="entry-form">
            <div className="entry-title">
              <div>
                <div className="eyebrow">
                  {runs.length ? "НОВОЕ ИСПЫТАНИЕ" : "НАЧАЛО РАБОТЫ"}
                </div>
                <h3>
                  {runs.length
                    ? "Начать новое испытание"
                    : "Введите начальный баланс"}
                </h3>
              </div>
            </div>
            <p className="muted">
              Укажите любую положительную сумму. Предыдущие испытания
              и сделки останутся в истории.
            </p>
            <form onSubmit={startChallenge}>
              <div className="form-grid">
                <label>
                  Начальный баланс, $
                  <input
                    value={initialBalance}
                    onChange={e => setInitialBalance(e.target.value)}
                    placeholder="Например, 200"
                    inputMode="decimal"
                    required
                  />
                </label>
                <button className="save-btn" disabled={loading}>
                  <Plus size={17} />
                  {loading ? "Запуск..." : "Начать испытание"}
                </button>
              </div>
            </form>
          </section>
        )}

                {activeRun && allTrades === 0 && (
          <section className="settings-panel">
            <p className="muted">
              Если начальный баланс указан неверно и сделок ещё нет,
              вы можете отменить это пустое испытание.
            </p>
            <button
              className="outline-btn"
              onClick={cancelEmptyChallenge}
              disabled={loading}
            >
              {loading ? "Отмена..." : "Отменить пустое испытание"}
            </button>
          </section>
        )}
        {displayedRun && (
          <>
            <section className="stage-nav">
  <div className="section-heading">
    <div>
      <div className="eyebrow">МАРШРУТ ТРЕЙДЕРА</div>
      <h2>
        {displayedRun.stages.length === 35
          ? "35 этапов · 7 групп"
          : "Историческое испытание · 5 этапов"}
      </h2>
    </div>
    <span className="stage-count">
      {completedStages} из {displayedRun.stages.length} завершено
    </span>
  </div>

  {displayedRun.stages.length === 5 ? (
    <div className="stage-list">
      {displayedRun.stages.map((s, i) => {
        const status = s.status;

        return (
          <button
            key={s.id}
            onClick={() => {
              if (status !== "locked") setSelectedStage(i);
            }}
            className={`stage-chip ${selectedStage === i ? "selected" : ""} ${status}`}
          >
            <span className="stage-num">
  {status === "passed" ? (
    <>
      <Check size={15} />
      {(() => {
        const percent = getPassedStagePercent(s);
        return percent !== null
          ? `+${percent.toLocaleString("ru-RU", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            })}%`
          : "";
      })()}
    </>
  ) : i + 1}
</span>
            <span>{getStageTitle(s.stageNo, 5)}</span>
            <small>
              {status === "passed"
  ? (() => {
      const percent = getPassedStagePercent(s);
      return percent !== null
        ? `Пройден · ${percent >= 0 ? "+" : ""}${percent.toLocaleString("ru-RU", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })}%`
        : "Пройден";
    })()
  : status === "locked" ? "Закрыт"
  : status === "failed" ? "Не пройден"
  : "Активен"}
            </small>
          </button>
        );
      })}
    </div>
  ) : (
    <div className="stage-groups">
      {stageGroups.map((groupName, groupIndex) => {
        const firstStage = groupIndex * 5 + 1;
        const lastStage = firstStage + 4;

        return (
          <div className="stage-group" key={groupName}>
            <div className="stage-group-heading">
              <strong>{groupName}</strong>
              <small>
                ЭТАПЫ {firstStage}–{lastStage}
              </small>
            </div>

            <div className="stage-list">
              {Array.from({ length: 5 }, (_, offset) => {
                const stageNo = firstStage + offset;
                const index = stageNo - 1;
                const s = displayedRun.stages[index];
                const status = s?.status ?? "locked";

                return (
                  <button
                    key={stageNo}
                    onClick={() => {
                      if (s && status !== "locked") {
                        setSelectedStage(index);
                      }
                    }}
                    className={`stage-chip ${selectedStage === index ? "selected" : ""} ${status}`}
                    disabled={!s || status === "locked"}
                  >
                    <span className="stage-num">
                      {status === "passed" ? (
                        <>
                          <Check size={15} />
                          {(() => {
                            const percent = getPassedStagePercent(s);
                            return percent !== null
                              ? `${percent >= 0 ? "+" : ""}${percent.toLocaleString("ru-RU", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2
                                })}%`
                              : "";
                          })()}
                        </>
                      ) : stageNo}
                    </span>
                    <span>Этап {stageNo}</span>
                    <small>
                      {status === "passed"
                        ? (() => {
                            const percent = getPassedStagePercent(s);
                            return percent !== null
                              ? `Пройден · ${percent >= 0 ? "+" : ""}${percent.toLocaleString("ru-RU", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2
                                })}%`
                              : "Пройден";
                          })()
                        : status === "locked" ? "Закрыт"
                        : status === "failed" ? "Не пройден"
                        : "Активен"}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  )}
</section>
            {activeRun && stage && attempt && (
              <section className="workspace">
                <div className="workspace-head">
                  <div>
                    <div className="eyebrow">
                      ЭТАП {stage.stageNo} · {getStageTitle(stage.stageNo, displayedRun.stages.length).toUpperCase()}
                    </div>
                    <h2>{getStageTitle(stage.stageNo, displayedRun.stages.length)}</h2>
                    <p>
                      Попытка {attempt.attemptNo} из 3
                      <span className="dot"> • </span>
                      Сделка {Math.min(currentTrade, 50)} из 50
                    </p>
                  </div>
                    <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    <div className="target-badge">
                      <Target size={16} /> Цель этапа: +2%
                    </div>

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={cancelChallenge}
                      disabled={loading}
                    >
                      Отменить испытание
                    </button>
                  </div>
                </div>

                <div className="progress-layout">
                  <div className="ring-wrap">
                    <div
                      className="progress-ring"
                      style={{
                        background: `conic-gradient(#c9a45c ${Math.max(0, Math.min(360, progress * 3.6))}deg, #26313a 0deg)`
                      }}
                    >
                      <div className="ring-inner">
                        <strong>{resultPercent >= 0 ? "+" : ""}{resultPercent.toFixed(2)}%</strong>
                        <span>ПРОГРЕСС</span>
                      </div>
                    </div>
                    <div className="ring-caption">Чистый результат попытки</div>
                  </div>

                  <div className="progress-details">
                    <div className="detail-row">
                      <span>Начальный баланс попытки</span>
                      <strong>${money(attempt.startBalance)}</strong>
                    </div>
                    <div className="detail-row">
                      <span>Чистая прибыль / убыток</span>
                      <strong className={net >= 0 ? "positive" : "negative"}>
                        {net >= 0 ? "+" : ""}${money(net)}
                      </strong>
                    </div>
                    <div className="detail-row">
                      <span>Цель в деньгах</span>
                      <strong>${money(target)}</strong>
                    </div>
                    <div className="progress-track">
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <small>
                      Прибыль сверх цели засчитывается полностью.
                      Убытки уменьшают общий результат.
                    </small>
                  </div>
                </div>

                <div className="tables-title">
                  <div>
                    <h3>Журнал сделок</h3>
                    <p>Номер сделки синхронизирован в обеих таблицах</p>
                  </div>
                  <span className="live-dot">
                    {canTrade ? "АКТИВНЫЙ ЭТАП" : "ПРОСМОТР"}
                  </span>
                </div>

                <div className="trade-tables">
                  <div className="trade-table">
                    <div className="table-head">
                      <span>01 / РЕЗУЛЬТАТ</span>
                      <strong>Прибыль / убыток</strong>
                    </div>
                    <div className="cells">
                      {Array.from({ length: 50 }, (_, i) => {
                        const trade = trades.find(t => t.tradeNo === i + 1);
                        return (
                          <div
                            key={i}
                            className={`cell ${trade ? "filled" : i === trades.length ? "current" : ""} ${trade ? (trade.pnl >= 0 ? "win" : "loss") : ""}`}
                          >
                            {trade
                              ? (trade.pnl >= 0 ? "+" : "") + money(trade.pnl)
                              : String(i + 1).padStart(2, "0")}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="trade-table">
                    <div className="table-head">
                      <span>02 / ОБЪЁМ</span>
                      <strong>Закрытый лот</strong>
                    </div>
                    <div className="cells">
                      {Array.from({ length: 50 }, (_, i) => {
                        const trade = trades.find(t => t.tradeNo === i + 1);
                        return (
                          <div
                            key={i}
                            className={`cell ${trade ? "filled" : i === trades.length ? "current" : ""}`}
                          >
                            {trade ? trade.lot.toFixed(2) : String(i + 1).padStart(2, "0")}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {canTrade && (
                  <form className="entry-form" onSubmit={saveTrade}>
                    <div className="entry-title">
                      <div>
                        <div className="eyebrow">НОВАЯ ЗАПИСЬ</div>
                        <h3>Сделка №{currentTrade}</h3>
                      </div>
                      <span>Поля обеих таблиц заполняются вместе</span>
                    </div>
                    <div className="form-grid">
                      <label>
                        Прибыль / убыток, $
                        <input
                          value={pnl}
                          onChange={e => setPnl(e.target.value)}
                          placeholder="Например, 12.50"
                          inputMode="decimal"
                          required
                        />
                      </label>
                      <label>
                        Фактический закрытый лот
                        <input
                          value={lot}
                          onChange={e => setLot(e.target.value)}
                          placeholder="0.01"
                          inputMode="decimal"
                          required
                        />
                      </label>
                      <button className="save-btn" disabled={loading}>
                        <Plus size={17} />
                        {loading ? "Сохранение..." : "Сохранить сделку"}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {!activeRun && displayedRun.status !== "cancelled" && (
              <section className="game-over">
                <div className="eyebrow">
                  {displayedRun.status === "completed"
                    ? "ИСПЫТАНИЕ ЗАВЕРШЕНО"
                    : "ИСПЫТАНИЕ ОКОНЧЕНО"}
                </div>
                <h2>
                  {displayedRun.status === "completed"
                    ? "Все 35 этапов пройдены!"
                    : "Попытки исчерпаны"}
                </h2>
                <p>
                  Результаты сохранены в Supabase. Вы можете начать новое
                  испытание, указав другой начальный баланс.
                </p>
              </section>
            )}
          </>
        )}

        <section className="recommendation">
          <div className="rec-icon"><CircleHelp size={20} /></div>
          <div>
            <strong>Расчёт торговых рекомендаций</strong>
            <p>
              Подсказки по лоту, Take Profit и Stop Loss появятся после
              настройки инструмента, валюты счёта, стоимости пункта
              и допустимого риска. Универсальные значения могут быть неверными.
            </p>
          </div>
          <button className="outline-btn" onClick={() => setShowSetup(!showSetup)}>
            Настроить <ChevronDown size={15} />
          </button>
        </section>

        {showSetup && (
          <section className="settings-panel">
            <div className="form-grid">
              <label>
                Торговый инструмент
                <select value={instrument} onChange={e => setInstrument(e.target.value)}>
                  <option>EUR/USD</option>
                  <option>GBP/USD</option>
                  <option>USD/JPY</option>
                  <option>XAU/USD</option>
                  <option>BTC/USD</option>
                  <option>Другой инструмент</option>
                </select>
              </label>
              <label>
                Риск на сделку
                <select>
                  <option>0,5% от баланса</option>
                  <option>1% от баланса</option>
                  <option>2% от баланса</option>
                </select>
              </label>
            </div>
            <p className="muted">
              Выбранный инструмент: {instrument}. Для точного расчёта
              необходимы спецификации контракта и стоимость пункта у вашего брокера.
            </p>
          </section>
        )}

        <section className="history-section">
          <button className="history-toggle" onClick={() => setHistoryOpen(!historyOpen)}>
            <span>
              <BarChart3 size={18} /> История всех испытаний
              <small>{history.length} сделок</small>
            </span>
            <ChevronDown className={historyOpen ? "rotate" : ""} />
          </button>

          {historyOpen && (
            <div className="history-list">
              {runs.length === 0 ? (
                <p className="muted">История пока пуста.</p>
              ) : (
                runs.map(run => (
                  <div key={run.id} className="history-run">
                    <strong>
                      Испытание · {new Date(run.createdAt).toLocaleDateString("ru-RU")}
                    </strong>
                    <span>
                      Начальный баланс: ${money(run.initialBalance)}
                      {" · "}
                      Итоговый баланс: ${money(run.currentBalance)}
                    </span>
                    <small>
                      Статус: {
                        run.status === "active" ? "Активно" :
                        run.status === "completed" ? "Успешно завершено" :
                          run.status === "cancelled" ? "Отменено" :
                            "Не пройдено"
                      }
                    </small>
                    {run.stages.map(s => (
                      <div key={s.id} className="history-row">
                        <span>
                          Этап {s.stageNo} · {getStageTitle(s.stageNo, run.stages.length)}
                        </span>
                        <small>
                          {s.attempts.reduce((n, a) => n + a.trades.length, 0)} сделок
                        </small>
                        <strong>
                          {s.status === "passed" ? "Пройден" :
                            s.status === "failed" ? "Не пройден" :
                              s.status === "active" ? "Активен" : "Закрыт"}
                        </strong>
                      </div>
                    ))}
                  </div>
                ))
              )}

              {hasHistory && history.slice().reverse().map((t, i) => (
                <div className="history-row" key={`${t.runId}-${t.stage}-${t.attempt}-${t.trade}-${i}`}>
                  <span>
                    Этап {t.stage} · Попытка {t.attempt} · Сделка {t.trade}
                  </span>
                  <strong className={t.pnl >= 0 ? "positive" : "negative"}>
                    {t.pnl >= 0 ? "+" : ""}${money(t.pnl)}
                  </strong>
                  <small>{t.lot.toFixed(2)} лота</small>
                </div>
              ))}
            </div>
          )}
        </section>

        {notice && (
          <div className="toast" role="status">
            {notice}
            <button onClick={() => setNotice("")}>×</button>
          </div>
        )}

        <footer>
          <span>PROFITTRACK-50</span>
          <span>Торговый журнал · Русская версия</span>
          <span>{user ? "· Supabase подключён" : "Вход через Google"}</span>
        </footer>
      </main>
    </div>
  );
}
