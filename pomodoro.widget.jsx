// 番茄钟桌面插件 (Pomodoro Timer Widget)
// 兼容 Übersicht 1.6 的 VirtualDomWidget API：使用 module-level state + dispatch 重新渲染

export const command = "";
export const refreshFrequency = false;

const WORK_PRESETS = [15, 30, 45];
const DEFAULT_BREAK_MINUTES = 5;
const POSITION_KEY = "pomodoro-widget-position-v2";
const POSITION_KEY_LEGACY = "pomodoro-widget-position";

// 播放提示音
const playAlarm = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const playTone = (freq, start, duration, type = "square") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.4, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };

    playTone(880, 0, 0.25);
    playTone(880, 0.3, 0.25);
    playTone(880, 0.6, 0.5);

    setTimeout(() => ctx.close(), 1500);
  } catch (err) {
    console.error("播放提示音失败:", err);
  }
};

// 格式化时间为 MM:SS
const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

// 模块级状态
let state = {
  screen: "main", // main, timer, finished, break, breakFinished
  remaining: 0,
  paused: false,
  mode: "once", // once, loop
  breakMinutes: String(DEFAULT_BREAK_MINUTES),
  lastWorkMinutes: 25,
  customMinutes: "",
  alert: false,
};

let dispatchRef = null;
let timerIntervalId = null;
let alertIntervalId = null;

// 拖动位置（使用百分比偏移，适配多显示器不同分辨率）
let position = { xPct: 0, yPct: 0 };
let isDragging = false;
let dragStart = { x: 0, y: 0, posXPct: 0, posYPct: 0 };
let cardEl = null;
let resizeHandler = null;

const loadPosition = () => {
  try {
    const saved = localStorage.getItem(POSITION_KEY);
    if (saved) {
      position = JSON.parse(saved);
      return;
    }

    // 兼容旧版本：像素偏移转换为百分比偏移
    const legacy = localStorage.getItem(POSITION_KEY_LEGACY);
    if (legacy) {
      const { x, y } = JSON.parse(legacy);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw && vh) {
        position = {
          xPct: (x / vw) * 100,
          yPct: (y / vh) * 100,
        };
        localStorage.removeItem(POSITION_KEY_LEGACY);
        savePosition();
      }
    }
  } catch (err) {
    console.error("读取位置失败:", err);
  }
};

const savePosition = () => {
  try {
    localStorage.setItem(POSITION_KEY, JSON.stringify(position));
  } catch (err) {
    console.error("保存位置失败:", err);
  }
};

// 将 widget 强制限制在当前屏幕可视范围内
const clampPosition = () => {
  if (!cardEl) return;
  const rect = cardEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (!vw || !vh || !rect.width || !rect.height) return;

  const halfW = rect.width / 2;
  const halfH = rect.height / 2;

  // left = vw * (0.5 + xPct/100) - halfW >= 0
  // right = vw * (0.5 + xPct/100) + halfW <= vw
  const minXPct = (halfW / vw - 0.5) * 100;
  const maxXPct = (0.5 - halfW / vw) * 100;
  const minYPct = (halfH / vh - 0.5) * 100;
  const maxYPct = (0.5 - halfH / vh) * 100;

  position = {
    xPct: Math.max(minXPct, Math.min(maxXPct, position.xPct)),
    yPct: Math.max(minYPct, Math.min(maxYPct, position.yPct)),
  };
};

const showNotification = (title, message) => {
  const escape = (str) => str.replace(/"/g, '\\"');
  const script = `osascript -e 'display notification "${escape(message)}" with title "${escape(title)}"'`;
  fetch('/run/', { method: 'POST', body: script }).catch((err) => {
    console.error("发送通知失败:", err);
  });
};

const updateRootPosition = () => {
  if (!cardEl) return;
  const root = cardEl.parentNode;
  if (!root) return;
  root.style.left = `calc(50% + ${position.xPct}%)`;
  root.style.top = `calc(50% + ${position.yPct}%)`;
};

const startDrag = (e) => {
  isDragging = true;
  dragStart = {
    x: e.clientX,
    y: e.clientY,
    posXPct: position.xPct,
    posYPct: position.yPct,
  };
  document.addEventListener("mousemove", onDrag);
  document.addEventListener("mouseup", stopDrag);
  if (cardEl) cardEl.classList.add("dragging");
};

const onDrag = (e) => {
  if (!isDragging) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!vw || !vh) return;
  const deltaXPct = ((e.clientX - dragStart.x) / vw) * 100;
  const deltaYPct = ((e.clientY - dragStart.y) / vh) * 100;
  position = {
    xPct: dragStart.posXPct + deltaXPct,
    yPct: dragStart.posYPct + deltaYPct,
  };
  updateRootPosition();
};

const stopDrag = () => {
  isDragging = false;
  document.removeEventListener("mousemove", onDrag);
  document.removeEventListener("mouseup", stopDrag);
  if (cardEl) cardEl.classList.remove("dragging");
  clampPosition();
  updateRootPosition();
  savePosition();
};

const triggerRender = () => {
  if (dispatchRef) dispatchRef({ type: "RENDER" });
};

const clearTimer = () => {
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
};

const startAlert = () => {
  stopAlert();
  playAlarm();
  alertIntervalId = setInterval(() => {
    playAlarm();
    triggerRender();
  }, 2500);
  state = { ...state, alert: true };
  triggerRender();
};

const stopAlert = () => {
  if (alertIntervalId) {
    clearInterval(alertIntervalId);
    alertIntervalId = null;
  }
  state = { ...state, alert: false };
  triggerRender();
};

const startWork = (minutes) => {
  stopAlert();
  clearTimer();
  state = {
    ...state,
    screen: "timer",
    remaining: minutes * 60,
    paused: false,
    lastWorkMinutes: minutes,
  };
  timerIntervalId = setInterval(tick, 1000);
  triggerRender();
};

const startBreak = () => {
  stopAlert();
  clearTimer();
  const minutes = parseInt(state.breakMinutes, 10) || DEFAULT_BREAK_MINUTES;
  state = {
    ...state,
    screen: "break",
    remaining: minutes * 60,
    paused: false,
  };
  timerIntervalId = setInterval(tick, 1000);
  triggerRender();
};

const goMain = () => {
  stopAlert();
  clearTimer();
  state = {
    ...state,
    screen: "main",
    remaining: 0,
    paused: false,
  };
  triggerRender();
};

const finishWork = () => {
  clearTimer();
  startAlert();
  showNotification("🍅 番茄钟", state.mode === "loop" ? "专注完成，准备休息" : "专注时间到");
  state = { ...state, screen: "finished", remaining: 0 };
  triggerRender();
};

const finishBreak = () => {
  clearTimer();
  startAlert();
  showNotification("🍅 番茄钟", "休息结束，准备开始下一轮专注");
  state = { ...state, screen: "breakFinished", remaining: 0 };
  triggerRender();
};

const tick = () => {
  if (state.screen === "main" || state.paused) return;
  state = { ...state, remaining: state.remaining - 1 };
  if (state.remaining <= 0) {
    state = { ...state, remaining: 0 };
    triggerRender();
    if (state.screen === "break") {
      finishBreak();
    } else {
      finishWork();
    }
  } else {
    triggerRender();
  }
};

export const initialState = state;

export const init = (dispatch) => {
  dispatchRef = dispatch;
  loadPosition();

  if (resizeHandler) window.removeEventListener("resize", resizeHandler);
  resizeHandler = () => {
    clampPosition();
    updateRootPosition();
  };
  window.addEventListener("resize", resizeHandler);
};

export const updateState = (event, prevState) => {
  return state;
};

export const className = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap');

  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 280px;
  color: #fff;
  user-select: none;

  .card {
    position: relative;
    background: rgba(30, 30, 35, 0.88);
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
    border-radius: 18px;
    padding: 18px;
    box-shadow: 0 16px 50px rgba(0, 0, 0, 0.45);
    transition: transform 0.3s ease, box-shadow 0.3s ease, background 0.3s ease;
  }

  .card.alert {
    animation: flashAlert 0.5s ease-in-out infinite;
    box-shadow: 0 0 80px rgba(255, 80, 80, 0.8);
  }

  .card.dragging {
    transition: none;
  }

  @keyframes flashAlert {
    0%, 100% {
      background: rgba(30, 30, 35, 0.88);
      transform: translate(0) scale(1);
    }
    50% {
      background: rgba(180, 40, 40, 0.95);
      transform: scale(1.08);
    }
  }

  .drag-handle {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 48px;
    cursor: grab;
    z-index: 10;
    border-radius: 18px 18px 0 0;
  }

  .drag-handle:active {
    cursor: grabbing;
  }

  h1 {
    position: relative;
    margin: 0 0 14px;
    padding-top: 4px;
    text-align: center;
    font-size: 18px;
    font-weight: 800;
    z-index: 5;
    pointer-events: none;
  }

  .presets {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 10px;
  }

  button, .mode-label {
    cursor: pointer;
    transition: transform 0.08s, opacity 0.15s;
  }

  button:active {
    transform: scale(0.96);
  }

  .btn-preset {
    border: none;
    border-radius: 12px;
    padding: 10px 0;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%);
  }

  .custom-row {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
  }

  .custom-input, .break-input {
    border: none;
    border-radius: 12px;
    padding: 10px 12px;
    font-size: 14px;
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
    outline: none;
  }

  .custom-input {
    flex: 1;
  }

  .custom-input::placeholder, .break-input::placeholder {
    color: rgba(255, 255, 255, 0.45);
  }

  .btn-custom {
    border: none;
    border-radius: 12px;
    padding: 0 14px;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
    background: #4ecdc4;
  }

  .mode-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.85);
  }

  .mode-label {
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }

  .mode-label input {
    accent-color: #ff6b6b;
    width: 14px;
    height: 14px;
  }

  .break-field {
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }

  .break-input {
    width: 46px;
    flex: none;
    padding: 6px 8px;
    font-size: 13px;
    text-align: center;
  }

  .break-input:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .timer-display {
    text-align: center;
    font-size: 52px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    letter-spacing: -2px;
    margin: 8px 0 16px;
  }

  .timer-label {
    text-align: center;
    font-size: 13px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.7);
    margin-bottom: 4px;
  }

  .finished-title {
    text-align: center;
    font-size: 24px;
    font-weight: 800;
    margin: 8px 0 10px;
  }

  .finished-subtitle {
    text-align: center;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.8);
    margin-bottom: 18px;
  }

  .controls {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }

  .controls.three {
    grid-template-columns: repeat(3, 1fr);
  }

  .control-btn {
    border: none;
    border-radius: 12px;
    padding: 10px 0;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
  }

  .btn-pause { background: #f7b731; }
  .btn-add { background: #5f27cd; }
  .btn-stop { background: #576574; }
  .btn-skip { background: #1dd1a1; }
  .btn-primary { background: #ff6b6b; }

  .hidden {
    display: none !important;
  }
`;

export const render = (props, dispatch) => {
  const startPreset = (minutes) => {
    startWork(minutes);
  };

  const startCustom = () => {
    const minutes = parseInt(state.customMinutes, 10);
    if (!minutes || minutes <= 0) return;
    startWork(minutes);
  };

  const togglePause = () => {
    state = { ...state, paused: !state.paused };
    triggerRender();
  };

  const addFive = () => {
    state = { ...state, remaining: state.remaining + 5 * 60 };
    triggerRender();
  };

  const stopTimer = () => {
    goMain();
  };

  const skipBreak = () => {
    stopAlert();
    clearTimer();
    startWork(state.lastWorkMinutes);
  };

  const handleWorkFinished = () => {
    stopAlert();
    if (state.mode === "loop") {
      startBreak();
    } else {
      goMain();
    }
  };

  const handleBreakFinished = () => {
    stopAlert();
    clearTimer();
    startWork(state.lastWorkMinutes);
  };

  const isLoop = state.mode === "loop";

  return (
    <div
      ref={(el) => { cardEl = el; if (!isDragging) clampPosition(); updateRootPosition(); }}
      className={`card ${state.alert ? "alert" : ""}`}
    >
      <div className="drag-handle" onMouseDown={startDrag} />

      {/* 主界面 */}
      <div className={state.screen === "main" ? "" : "hidden"}>
        <h1>🍅 番茄钟</h1>
        <div className="presets">
          {WORK_PRESETS.map((m) => (
            <button key={m} className="btn-preset" onClick={() => startPreset(m)}>
              {m} 分钟
            </button>
          ))}
        </div>
        <div className="custom-row">
          <input
            className="custom-input"
            type="number"
            min="1"
            placeholder="自定义分钟"
            value={state.customMinutes}
            onChange={(e) => { state = { ...state, customMinutes: e.target.value }; triggerRender(); }}
          />
          <button className="btn-custom" onClick={startCustom}>开始</button>
        </div>
        <div className="mode-row">
          <label className="mode-label">
            <input
              type="radio"
              name="pomodoro-mode"
              value="once"
              checked={state.mode === "once"}
              onChange={() => { state = { ...state, mode: "once" }; triggerRender(); }}
            />
            运行一次
          </label>
          <label className="mode-label">
            <input
              type="radio"
              name="pomodoro-mode"
              value="loop"
              checked={state.mode === "loop"}
              onChange={() => { state = { ...state, mode: "loop" }; triggerRender(); }}
            />
            一直运行
          </label>
          <div className="break-field">
            休息
            <input
              className="break-input"
              type="number"
              min="1"
              value={state.breakMinutes}
              disabled={!isLoop}
              onChange={(e) => { state = { ...state, breakMinutes: e.target.value }; triggerRender(); }}
            />
            分钟
          </div>
        </div>
      </div>

      {/* 专注倒计时 */}
      <div className={state.screen === "timer" ? "" : "hidden"}>
        <div className="timer-label">{state.paused ? "已暂停" : "专注中"}</div>
        <div className="timer-display">{formatTime(state.remaining)}</div>
        <div className="controls three">
          <button className="control-btn btn-pause" onClick={togglePause}>
            {state.paused ? "继续" : "暂停"}
          </button>
          <button className="control-btn btn-add" onClick={addFive}>+5 分钟</button>
          <button className="control-btn btn-stop" onClick={stopTimer}>停止</button>
        </div>
      </div>

      {/* 专注结束 / 提醒界面 */}
      <div className={state.screen === "finished" ? "" : "hidden"}>
        <div className="finished-title">⏰ 时间到！</div>
        <div className="finished-subtitle">
          {isLoop ? "专注完成，准备休息" : "专注完成"}
        </div>
        <div className="controls">
          {isLoop ? (
            <button className="control-btn btn-primary" onClick={handleWorkFinished}>开始休息</button>
          ) : (
            <button className="control-btn btn-primary" onClick={handleWorkFinished}>完成</button>
          )}
          <button className="control-btn btn-stop" onClick={stopTimer}>停止</button>
        </div>
      </div>

      {/* 休息倒计时 */}
      <div className={state.screen === "break" ? "" : "hidden"}>
        <div className="timer-label">休息时间</div>
        <div className="timer-display">{formatTime(state.remaining)}</div>
        <div className="controls">
          <button className="control-btn btn-stop" onClick={stopTimer}>停止</button>
          <button className="control-btn btn-skip" onClick={skipBreak}>跳过休息</button>
        </div>
      </div>

      {/* 休息结束 / 继续提醒 */}
      <div className={state.screen === "breakFinished" ? "" : "hidden"}>
        <div className="finished-title">☕ 休息结束</div>
        <div className="finished-subtitle">准备开始下一轮专注</div>
        <div className="controls">
          <button className="control-btn btn-primary" onClick={handleBreakFinished}>继续</button>
          <button className="control-btn btn-stop" onClick={stopTimer}>停止</button>
        </div>
      </div>
    </div>
  );
};
