// Phase 3 feature: Gemini-powered enrichment. Everything here is optional: when offline or without a Gemini
// key, these controls hide themselves and the core app (diagnostic, practice, groups) works as before.
// Results are cached on the device so they stay available offline.

import { h, bi, toast } from "../ui.js";
import { db } from "../db.js";
import { api, state } from "../state.js";
import { diagnoseItemHooks } from "../screens/diagnose.js";
import { readAloudHooks } from "../screens/practice.js";
import { childCardHooks } from "../screens/child.js";
import { groupSectionHooks, activityCard } from "../screens/group.js";
import { settingsHooks } from "../screens/settings.js";
import { t, L } from "../i18n.js";

const READ_PASS = 0.85; // share of words read correctly that counts as a successful read-aloud
const aiReady = () => state.online && state.gemini;

export async function aiFeature() {
  await mergeApprovedStories();

  // Read-aloud scoring in practice: record -> Gemini scores -> auto-mark, misread words feed later practice
  readAloudHooks.push((item, mark, ctx) => {
    if (!aiReady()) return null;
    return recorder(item.text, (res) => {
      const missed = (res.missed_or_wrong_words || []).slice(0, 10);
      ctx.progress.missed_words = [...new Set([...(ctx.progress.missed_words || []), ...missed])].slice(-30);
      mark((res.accuracy || 0) >= READ_PASS);
    });
  });

  // Read-aloud scoring in the diagnostic for read_aloud items
  diagnoseItemHooks.push((item, answer) => {
    if (item.format !== "read_aloud" || !aiReady()) return null;
    return recorder(item.stimulus, (res) => answer((res.accuracy || 0) >= READ_PASS), { autoAnswerDelay: 1800 });
  });

  // Group page: AI activities (cached) + bundled pre-generated ones
  groupSectionHooks.push(async ({ skillId, skill, members }) => {
    const key = `ai_act_${skillId}`;
    let cached = await db.getMeta(key);
    const bundled = state.bundle.ai_content?.activities?.[skillId];
    const box = h("div", {});
    const render = () => {
      const acts = cached?.activities || bundled?.activities || [];
      const reviewed = cached ? false : !!bundled?.reviewed;
      box.replaceChildren(
        ...acts.map((a, k) => activityCard(a, `AI سرگرمی ${k + 1}`, reviewed ? `AI activity ${k + 1}` : `AI activity ${k + 1} · needs your review`)),
        aiReady()
          ? h("div", { class: "row-actions" }, h("button", { class: "btn ghost", onclick: generate }, acts.length ? "🔄 نئی AI سرگرمیاں" : t("✨ AI سے سرگرمیاں بنائیں", "Generate activities")))
          : acts.length ? null : h("p", { class: "muted" }, t("AI سرگرمیوں کے لیے انٹرنیٹ اور سرور چاہیے", "Connect to the server for AI activities"))
      );
    };
    const generate = async (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = "…";
      try {
        const res = await api("/ai/recommendations", { skill_id: skillId, group_size: Math.max(1, members.length), class_level: Math.max(1, ...members.map((m) => m.cls), skill.expected_class) });
        if (res.source !== "gemini") throw new Error(res.error || "AI not available");
        cached = { activities: res.activities, at: Date.now() };
        await db.setMeta(key, cached);
      } catch (err) {
        toast(`${t("AI دستیاب نہیں", "AI not available")}: ${err.message.slice(0, 60)}`);
      }
      render();
    };
    render();
    return h("section", { class: "card" }, bi("AI سرگرمیاں", "AI-generated activities (Gemini)", "section-title"), box);
  });

  // Child page: notes for parents / teacher (with WhatsApp share for the home channel)
  childCardHooks.push(async (child, result) => {
    if (!result) return null;
    const out = h("div", {});
    const show = (note, audience) => {
      const summary = L(note, "summary");
      const tip = L(note, "practice_tip");
      const text = `${child.name}: ${summary}\n${tip || ""}`.trim();
      out.replaceChildren(
        h("div", { class: "note", dir: state.lang === "en" && note.summary_en ? "ltr" : "rtl" }, h("p", {}, summary), tip ? h("p", { class: "tip" }, "🏠 ", tip) : null),
        h("div", { class: "row-actions" },
          audience === "parent" ? h("a", { class: "btn small", href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" }, t("واٹس ایپ پر بھیجیں", "WhatsApp")) : null,
          h("button", { class: "btn ghost small", onclick: () => navigator.clipboard?.writeText(text).then(() => toast(t("کاپی ہو گیا", "Copied"))) }, t("کاپی", "Copy")))
      );
    };
    const make = (audience) => async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const note = await api("/ai/summary", { child_name: child.name, child_class: child.cls, mastered: result.mastered, gaps: result.root_gaps, audience });
        await db.setMeta(`note_${child.id}_${audience}`, note);
        show(note, audience);
      } catch (err) {
        toast(`${t("AI دستیاب نہیں", "AI not available")}: ${err.message.slice(0, 60)}`);
      }
      btn.disabled = false;
    };
    const cachedParent = await db.getMeta(`note_${child.id}_parent`);
    if (cachedParent) show(cachedParent, "parent");
    if (!aiReady() && !cachedParent) return null;
    return h(
      "section",
      { class: "card" },
      bi("پیغام", "AI notes for parents and teacher", "section-title"),
      aiReady()
        ? h("div", { class: "row-actions" },
            h("button", { class: "btn ghost small", onclick: make("parent") }, t("👪 والدین کے لیے", "For parents")),
            h("button", { class: "btn ghost small", onclick: make("teacher") }, t("👩‍🏫 استاد کے لیے", "For teacher")))
        : null,
      out
    );
  });

  // Settings: generate new reading stories, review and approve them before children see them
  settingsHooks.push(() => {
    const list = h("div", {});
    const render = async () => {
      const stories = (await db.getMeta("ai_stories")) || [];
      list.replaceChildren(
        ...stories.map((s, k) =>
          h("div", { class: `story-review ${s.reviewed ? "ok" : ""}` },
            h("p", {}, s.text),
            h("ul", { class: "muted" }, s.questions.map((q) => h("li", {}, `${q.question} → ${q.answer}`))),
            h("div", { class: "row-actions" },
              s.reviewed ? h("span", { class: "chip mastered small" }, t("منظور شدہ", "Approved"))
                : h("button", { class: "btn small", onclick: () => setReviewed(k, true) }, t("✓ منظور کریں", "Approve")),
              h("button", { class: "btn ghost small", onclick: () => remove(k) }, t("حذف", "Delete"))))
        )
      );
    };
    const save = async (stories) => { await db.setMeta("ai_stories", stories); await mergeApprovedStories(); render(); };
    const setReviewed = async (k, v) => { const s = (await db.getMeta("ai_stories")) || []; s[k].reviewed = v; save(s); };
    const remove = async (k) => { const s = (await db.getMeta("ai_stories")) || []; s.splice(k, 1); save(s); };
    const generate = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const existing = (await db.getMeta("ai_stories")) || [];
        const avoid = [...state.bundle.reading_pool.stories, ...existing].map((s) => s.text.slice(0, 40));
        const st = await api("/ai/story", { level: "story", topic: TOPICS[existing.length % TOPICS.length], avoid });
        st.id = `L${Date.now().toString(36)}`;
        await save([...existing, st]);
        toast(t("نئی کہانی تیار", "Review it before use"));
      } catch (err) {
        toast(`${t("AI دستیاب نہیں", "AI not available")}: ${err.message.slice(0, 60)}`);
      }
      btn.disabled = false;
    };
    render();
    return h("div", { class: "ai-stories" },
      h("h3", {}, t("AI کہانیاں", "AI reading stories")),
      h("p", { class: "muted" }, t("بچوں کو صرف منظور شدہ کہانیاں دکھائی جاتی ہیں", "Children only see stories you approve.")),
      aiReady() ? h("button", { class: "btn ghost", onclick: generate }, t("✨ نئی کہانی بنائیں", "Generate a story")) : null,
      list);
  });
}

const TOPICS = ["helping a friend", "a day at the bazaar", "looking after animals", "a rainy day in the village", "sharing food", "planting a tree"];

// Approved AI stories (device + pre-generated bundle) join the reading pool used by practice.
async function mergeApprovedStories() {
  const pool = state.bundle.reading_pool;
  if (!pool) return;
  pool._base ??= pool.stories.filter((s) => !s.source);
  const device = ((await db.getMeta("ai_stories")) || []).filter((s) => s.reviewed);
  const bundled = (state.bundle.ai_content?.stories || []).filter((s) => s.reviewed);
  pool.stories = [...pool._base, ...bundled, ...device];
}

// Microphone recorder -> /ai/reading-score. Shows the result, then calls onResult(result).
function recorder(expectedText, onResult, { autoAnswerDelay = 1500 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;
  const box = h("div", { class: "recorder" });
  let rec = null;
  let chunks = [];
  const idle = () =>
    box.replaceChildren(h("button", { class: "btn mic", onclick: start }, t("🎤 بچہ پڑھے، AI جانچے", "Record reading")), h("p", { class: "en" }, "Or mark ✓ / ✗ yourself below"));
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); upload(); };
      rec.start();
      box.replaceChildren(h("button", { class: "btn mic recording", onclick: () => rec.stop() }, t("⏹ روکیں", "Stop")), h("p", { class: "muted" }, t("ریکارڈنگ…", "Recording…")));
    } catch (e) {
      toast(t("مائیک کی اجازت نہیں ملی", "Microphone not available"));
      idle();
    }
  };
  const upload = async () => {
    box.replaceChildren(h("p", {}, t("AI جانچ رہا ہے…", "Scoring…")));
    try {
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      const form = new FormData();
      form.append("audio", blob, "reading.webm");
      form.append("expected_text", expectedText);
      const res = await api("/ai/reading-score", form, { form: true });
      const pct = Math.round(100 * (res.accuracy || 0));
      box.replaceChildren(
        h("div", { class: `read-result ${pct >= READ_PASS * 100 ? "ok" : "no"}` },
          h("strong", {}, t(`${pct}% الفاظ صحیح`, `${pct}% of words correct`)),
          res.missed_or_wrong_words?.length ? h("div", {}, t("مشکل الفاظ: ", "Difficult words: "), res.missed_or_wrong_words.map((w) => h("span", { class: "chip gap small" }, w))) : null,
          res.notes_en ? h("p", { class: "en" }, res.notes_en) : null)
      );
      setTimeout(() => onResult(res), autoAnswerDelay);
    } catch (e) {
      toast(`${t("AI جانچ ناکام", "AI scoring failed")}: ${e.message.slice(0, 60)}`);
      idle();
    }
  };
  idle();
  return box;
}
