import { useEffect, useState } from "react";
import { getAutostart, setAutostart } from "../lib/autostart";
import { checkForUpdate, getAppVersion, installUpdate, type UpdateInfo } from "../lib/updater";
import { testConnection } from "../lib/modelProvider";
import type { ReminderSettings } from "../lib/storage";
import type { ModelSettings } from "../types/task";

interface Props {
  value: ModelSettings;
  onSave: (v: ModelSettings) => void;
  reminderValue: ReminderSettings;
  onSaveReminder: (v: ReminderSettings) => void;
}

/** Model settings: one OpenAI-compatible endpoint for local or cloud models. */
export default function SettingsPanel({ value, onSave, reminderValue, onSaveReminder }: Props) {
  const [quiet, setQuiet] = useState(reminderValue);
  const [autostart, setAutostartState] = useState<boolean | null>(null);
  useEffect(() => { void getAutostart().then(setAutostartState); }, []);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState("");
  useEffect(() => { void getAppVersion().then(setAppVersion); }, []);
  const [form, setForm] = useState(value);
  const [status, setStatus] = useState<string>("");
  const set = (k: keyof ModelSettings) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <div className="settings">
      <h3>模型接口</h3>
      <p className="hint">
        统一走 OpenAI 兼容协议。本地模型示例：Ollama <code>http://localhost:11434/v1</code>，
        LM Studio <code>http://localhost:1234/v1</code>，本地可不填 Key。
        不配置模型时，桌宠用离线规则解析，功能不受影响。
      </p>
      <label>Base URL<input value={form.baseUrl} onChange={set("baseUrl")} placeholder="http://localhost:11434/v1" /></label>
      <label>API Key<input value={form.apiKey} onChange={set("apiKey")} type="password" placeholder="本地模型可留空" /></label>
      <label>对话 / 解析模型<input value={form.chatModel} onChange={set("chatModel")} placeholder="如 qwen2.5:7b" /></label>
      <label>视觉模型（认图片用）<input value={form.visionModel} onChange={set("visionModel")} placeholder="如 qwen2.5vl:7b，可留空" /></label>
      <div className="quick-add-row">
        <button
          type="button"
          onClick={async () => {
            setStatus("连接中…");
            try {
              const n = await testConnection(form);
              setStatus(`连接成功，该端点可见 ${n} 个模型`);
            } catch (err) {
              setStatus(`连接失败：${err instanceof Error ? err.message : String(err)}`);
            }
          }}
        >
          测试连接
        </button>
        <button type="button" className="primary" onClick={() => { onSave(form); setStatus("已保存"); }}>
          保存
        </button>
      </div>
      {status && <p className="hint">{status}</p>}

      <h3>应用</h3>
      <label className="check-row">
        <input
          type="checkbox"
          disabled={autostart === null}
          checked={autostart ?? false}
          onChange={async (e) => {
            const ok = await setAutostart(e.target.checked);
            if (ok) setAutostartState(e.target.checked);
          }}
        />
        开机自启（提醒要靠它：电脑重启后桌宠自己回来值班）
      </label>
      {autostart === null && <p className="hint">浏览器预览里不能设置自启，打包成应用后可用。</p>}
      <div className="quick-add-row">
        <span className="hint">当前版本 {appVersion ?? "—"}</span>
        <button
          type="button"
          onClick={async () => {
            setUpdateStatus("检查中…");
            setUpdate(null);
            try {
              const u = await checkForUpdate();
              if (u) {
                setUpdate(u);
                setUpdateStatus(`发现新版本 ${u.version}`);
              } else {
                setUpdateStatus("已经是最新版本");
              }
            } catch {
              setUpdateStatus("检查失败：更新服务还没配置好（发布者需先填签名公钥，见 RELEASE.md）");
            }
          }}
        >
          检查更新
        </button>
        {update && (
          <button
            type="button"
            className="primary"
            onClick={async () => {
              setUpdateStatus("下载中 0%");
              try {
                await installUpdate((pct) => setUpdateStatus(`下载中 ${pct}%`));
                setUpdateStatus("安装完成，正在重启…");
              } catch {
                setUpdateStatus("更新失败，请稍后再试");
              }
            }}
          >
            更新到 {update.version} 并重启
          </button>
        )}
      </div>
      {updateStatus && <p className="hint">{updateStatus}</p>}

      <h3>提醒与勿扰</h3>
      <p className="hint">
        提醒梯度：事件任务提前 1 天 / 1 小时 / 10 分钟 / 准点；截止任务提前 1 天 / 3 小时 / 30 分钟，逾期 1 小时升级。
        勿扰时段内，轻、中级提醒会推迟，强提醒（准点和逾期）仍会弹出。
      </p>
      <label className="check-row">
        <input
          type="checkbox"
          checked={quiet.quietEnabled}
          onChange={(e) => setQuiet({ ...quiet, quietEnabled: e.target.checked })}
        />
        启用勿扰时段
      </label>
      <div className="quick-add-row">
        <label>从<input type="time" value={quiet.quietStart} onChange={(e) => setQuiet({ ...quiet, quietStart: e.target.value })} /></label>
        <label>到<input type="time" value={quiet.quietEnd} onChange={(e) => setQuiet({ ...quiet, quietEnd: e.target.value })} /></label>
        <button type="button" className="primary" onClick={() => onSaveReminder(quiet)}>保存提醒设置</button>
      </div>
    </div>
  );
}
