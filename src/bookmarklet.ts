export {};

import packageJson from "../package.json";

/**
 * PaintBBS NEO launcher for the Niconico Encyclopedia Oekakiko editor.
 *
 * This file is bundled as an IIFE.  It deliberately uses the official NEO
 * distribution at a pinned release instead of copying the editor into the
 * bookmark URL: doing so keeps the bookmarklet well below browser URL limits.
 */

declare global {
  interface Window {
    Neo?: NeoApi;
    __nicoNeo?: { close(): void };
  }

  interface Document {
    paintBBSCallback?: (message: string) => boolean | string | void;
  }
}

interface NeoApi {
  params: Record<string, Record<string, string>>;
  init(): boolean;
  start(): void;
  setColor(color: string): void;
  storage: Storage | null;
  painter: {
    canvasCtx: CanvasRenderingContext2D[];
    getImage(): HTMLCanvasElement | null;
    updateDestCanvas(x: number, y: number, width: number, height: number): void;
  };
}

const DEFAULT_NEO_BASE = "https://oekakibbs.moe/apps/neo/";
const APP_VERSION = packageJson.version;
const NEO_GITHUB_REPOSITORY = "funige/neo";
const NEO_GITHUB_BRANCH = "master";
const NEO_LATEST_COMMIT_URL = `https://api.github.com/repos/${NEO_GITHUB_REPOSITORY}/commits/${NEO_GITHUB_BRANCH}`;
const NEO_JSDELIVR_BASE = `https://cdn.jsdelivr.net/gh/${NEO_GITHUB_REPOSITORY}`;
const ROOT_ID = "nico-neo-bookmarklet";
const COLOR_PICKER_ID = "nico-neo-color-picker";

function fail(message: string): never {
  window.alert(`NicoNEO: ${message}`);
  throw new Error(message);
}

function loadStylesheet(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`CSS を読み込めません: ${url}`));
    document.head.append(link);
  });
}

function loadScript(url: string): Promise<void> {
  if (window.Neo) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`NEO を読み込めません: ${url}`));
    document.head.append(script);
  });
}

function withCacheBust(url: string): string {
  const next = new URL(url);
  next.searchParams.set("nicoNeo", Date.now().toString(36));
  return next.href;
}

/** Resolve master once, then use an immutable jsDelivr URL for this launch. */
async function latestNeoBase(): Promise<string> {
  try {
    const response = await fetch(NEO_LATEST_COMMIT_URL, {
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/vnd.github+json" },
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw new Error(`GitHub API: ${response.status}`);
    const data: unknown = await response.json();
    const sha = typeof data === "object" && data !== null && "sha" in data
      ? (data as { sha?: unknown }).sha
      : undefined;
    if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha)) {
      throw new Error("GitHub API から NEO のコミット SHA を取得できませんでした。");
    }
    return `${NEO_JSDELIVR_BASE}@${sha}/dist/`;
  } catch (error) {
    console.warn("NicoNEO: 最新の NEO を取得できないため代替配信 URL を使用します。", error);
    return DEFAULT_NEO_BASE;
  }
}

async function loadNeo(): Promise<void> {
  const latestBase = await latestNeoBase();
  const loadFrom = async (base: string, cacheBust: boolean) => {
    const css = new URL("neo.css", base).href;
    const js = new URL("neo.js", base).href;
    await loadStylesheet(cacheBust ? withCacheBust(css) : css);
    await loadScript(cacheBust ? withCacheBust(js) : js);
    if (!window.Neo) throw new Error(`NEO が定義されませんでした: ${js}`);
  };

  try {
    await loadFrom(latestBase, latestBase === DEFAULT_NEO_BASE);
  } catch (error) {
    if (latestBase === DEFAULT_NEO_BASE) throw error;
    console.warn("NicoNEO: jsDelivr から NEO を読み込めないため代替配信 URL を使用します。", error);
    await loadFrom(DEFAULT_NEO_BASE, true);
  }
}

/**
 * Oekakiko keeps the image submitted to the server in #OImgBlog. #OEditBlog
 * is a separate interaction canvas, so choosing the visually largest canvas
 * can make an image appear on screen but submit as blank.
 */
function findOekakikoCanvas(): HTMLCanvasElement | null {
  const canvas = document.getElementById("OImgBlog");
  return canvas instanceof HTMLCanvasElement ? canvas : null;
}

function findNativeSubmit(canvas: HTMLCanvasElement): HTMLElement | null {
  const scope = canvas.closest("form, section, main, div") ?? document.body;
  const controls = [...scope.querySelectorAll<HTMLElement>("button, input[type=submit], input[type=button]" )];
  return controls.find((control) => /投稿|送信|完了|upload|submit/i.test(
    control instanceof HTMLInputElement ? control.value : control.textContent ?? "",
  )) ?? null;
}

function emitNativeEvents(canvas: HTMLCanvasElement): void {
  canvas.dispatchEvent(new Event("input", { bubbles: true }));
  canvas.dispatchEvent(new Event("change", { bubbles: true }));
}

async function readDraft(storage: Storage): Promise<HTMLImageElement[] | null> {
  // Match NEO's three-day lifetime and two-layer PNG session format.
  const timestamp = Number(storage.getItem("timestamp"));
  if (!(timestamp > 0 && Date.now() - timestamp <= 3 * 86400_000)) return null;
  const baseUrl = storage.getItem("layer0");
  const topUrl = storage.getItem("layer1");
  if (!baseUrl?.startsWith("data:image/png;base64,") || !topUrl?.startsWith("data:image/png;base64,")) {
    return null;
  }
  try {
    const images = await Promise.all([baseUrl, topUrl].map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    }));
    const [base, top] = images;
    return base.naturalWidth === top.naturalWidth && base.naturalHeight === top.naturalHeight
      ? images : null;
  } catch {
    return null; // Leave unreadable drafts untouched.
  }
}

function chooseSource(dialog: HTMLDialogElement): Promise<string> {
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}

function initNeo(neo: NeoApi, storage: Storage | null): void {
  // Both NEO distributions read window.localStorage directly during their
  // synchronous init(), and clear the draft if no restore is requested.
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  const isolated = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => isolated.get(key) ?? null,
      removeItem: (key: string) => isolated.delete(key),
    },
  });
  try {
    if (!neo.init()) throw new Error("NEO の描画領域を初期化できませんでした。");
  } finally {
    if (original) Object.defineProperty(window, "localStorage", original);
    else Reflect.deleteProperty(window, "localStorage");
    // NEO's pagehide handler must not replace or clear a pre-existing draft.
    neo.storage = storage;
  }
}

function install(): void {
  window.__nicoNeo?.close();

  const target = findOekakikoCanvas();
  if (!target) {
    fail("お絵カキコの編集画面で実行してください（投稿用 #OImgBlog が見つかりません）。");
  }

  let snapshot: ImageData | null = null;
  let unreadable = false;
  try {
    if (target.width && target.height) {
      snapshot = target.getContext("2d")?.getImageData(0, 0, target.width, target.height) ?? null;
      unreadable = !snapshot;
    }
  } catch {
    unreadable = true;
  }
  const width = Math.max(1, target.width || Math.round(target.getBoundingClientRect().width));
  const height = Math.max(1, target.height || Math.round(target.getBoundingClientRect().height));

  const root = document.createElement("div");
  root.id = ROOT_ID;
  // NEO itself creates one `.NEO` element and hides subsequent matches as a
  // duplicate-instance safeguard. The wrapper must not share that class.
  root.innerHTML = `
    <div class="nico-neo-shade" role="dialog" aria-modal="true" aria-label="PaintBBS NEO">
      <div class="nico-neo-panel">
        <div class="nico-neo-bar">
          <strong>NicoNEO v${APP_VERSION} / PaintBBS NEO</strong>
          <input id="${COLOR_PICKER_ID}" type="color" value="#000000" aria-label="描画色" title="描画色">
          <span>「投稿」でお絵カキコのキャンバスへ反映します</span>
          <button type="button" class="nico-neo-close" aria-label="閉じる">×</button>
        </div>
      </div>
    </div>
    <dialog aria-labelledby="nico-neo-source-title">
      <p id="nico-neo-source-title">どちらの絵から編集を始めますか？</p>
      <form method="dialog">
        <button value="canvas" autofocus>お絵カキコの絵を取り込む</button>
        <button value="draft">NEO の下書きを復元する</button>
        <button value="cancel">キャンセル</button>
      </form>
    </dialog>`;
  document.body.append(root);

  const style = document.createElement("style");
  style.textContent = `
    #${ROOT_ID} .nico-neo-shade{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;box-sizing:border-box;padding:20px 24px;background:#0009;overflow:hidden}
    #${ROOT_ID} .nico-neo-panel{max-width:100%;max-height:100%;overflow:hidden;background:#fff;box-shadow:0 8px 30px #000}
    #${ROOT_ID} .nico-neo-bar{position:relative;z-index:10000;display:flex;gap:12px;align-items:center;padding:8px 12px;color:#222;font:14px sans-serif}
    #${ROOT_ID} .nico-neo-bar span{flex:1}#${ROOT_ID} input[type=color]{width:28px;height:28px;padding:1px}.nico-neo-close{font-size:22px;line-height:1}
    /* NEO reparents the editor before measuring it. Reserve the title row in
       that same layout pass so the canvas and tools fit the remaining space. */
    #${ROOT_ID}:has(#neo-windowView > #neo-container) .nico-neo-shade{padding:0}
    #${ROOT_ID}:has(#neo-windowView > #neo-container) .nico-neo-panel{display:grid;grid-template-rows:auto minmax(0,1fr);width:100%;height:100%}
    #${ROOT_ID}:has(#neo-windowView > #neo-container) .nico-neo-bar{flex-wrap:wrap}
    #${ROOT_ID}:has(#neo-windowView > #neo-container) #neo-pageView{display:none}
    #${ROOT_ID} #neo-windowView:has(> #neo-container){position:relative;overflow:hidden}
    #${ROOT_ID} #neo-windowView > #neo-container{box-sizing:border-box}
    #${ROOT_ID} dialog form{display:flex;flex-wrap:wrap;gap:8px}
  `;
  document.head.append(style);

  const colorPicker = root.querySelector<HTMLInputElement>(`#${COLOR_PICKER_ID}`);
  const syncColorPicker = (event: Event) => {
    const color = (event as CustomEvent<{ hex?: unknown }>).detail?.hex;
    if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) && colorPicker) {
      colorPicker.value = color;
    }
  };
  document.addEventListener("neo:colorchange", syncColorPicker);
  colorPicker?.addEventListener("input", () => {
    window.Neo?.setColor(colorPicker.value);
  });

  const dialog = root.querySelector("dialog")!;
  const previousCallback = document.paintBBSCallback;
  const close = () => {
    if (dialog.open) dialog.close();
    if (document.paintBBSCallback === reflect) document.paintBBSCallback = previousCallback;
    document.removeEventListener("neo:colorchange", syncColorPicker);
    root.remove();
    style.remove();
    delete window.__nicoNeo;
  };
  root.querySelector<HTMLButtonElement>(".nico-neo-close")?.addEventListener("click", close);
  window.__nicoNeo = { close };

  // NEO calls this when its built-in 投稿 button is pressed. Returning false
  // prevents NEO's PaintBBS-protocol upload; the host editor remains responsible
  // for its normal authenticated submission.
  const reflect = (message: string) => {
    if (message !== "check") return undefined;
    const image = window.Neo?.painter.getImage();
    const context = target.getContext("2d");
    if (!image || !context) return false;
    context.save();
    context.clearRect(0, 0, target.width, target.height);
    context.drawImage(image, 0, 0, target.width, target.height);
    context.restore();
    emitNativeEvents(target);
    close();
    findNativeSubmit(target)?.focus();
    window.alert("NEO の絵をお絵カキコに反映しました。元の「投稿」ボタンで送信してください。");
    return false;
  };

  const start = async () => {
    try {
      const storage = window.localStorage;
      const draft = await readDraft(storage);
      if (!root.isConnected) return;
      const choice = draft ? await chooseSource(dialog) : "canvas";
      if (!root.isConnected) return;
      if (choice !== "canvas" && choice !== "draft") {
        close();
        return;
      }
      const images = choice === "draft" ? draft : null;
      if (!images && unreadable) throw new Error("お絵カキコの絵を取り込めませんでした。");

      await loadNeo();
      if (!root.isConnected) return;
      const neo = window.Neo;
      if (!neo) throw new Error("NEO の初期化に失敗しました。");

      const imageWidth = images?.[0].naturalWidth ?? width;
      const imageHeight = images?.[0].naturalHeight ?? height;
      const applet = document.createElement("div");
      applet.className = "neo-applet-paintbbs";
      // Leave space for the editor controls; NEO can scroll larger images.
      applet.dataset.width = String(Math.min(
        Math.max(imageWidth + 100, 400), Math.max(300, window.innerWidth - 48),
      ));
      applet.dataset.height = String(Math.min(
        Math.max(imageHeight + 160, 460), Math.max(360, window.innerHeight - 72),
      ));
      root.querySelector(".nico-neo-panel")!.append(applet);
      neo.params = {
        paintbbs: {
          image_width: String(imageWidth),
          image_height: String(imageHeight),
          neo_show_right_button: "true",
          neo_disable_grid_touch_move: "true",
          neo_confirm_unload: "false",
        },
      };
      const hasSavedDraft = ["timestamp", "layer0", "layer1"].some((key) => storage.getItem(key) !== null);
      initNeo(neo, hasSavedDraft ? null : storage);
      const painter = neo.painter;
      if (images) {
        images.forEach((image, index) => painter.canvasCtx[index].drawImage(image, 0, 0));
      } else if (snapshot) {
        painter.canvasCtx[0].putImageData(snapshot, 0, 0);
      }
      snapshot = null;
      painter.updateDestCanvas(0, 0, imageWidth, imageHeight);
      document.paintBBSCallback = reflect;
      neo.start();
    } catch (error) {
      if (!root.isConnected) return;
      close();
      window.alert(`NicoNEO: ${error instanceof Error ? error.message : "予期しないエラーです。"}`);
    }
  };
  void start();
}

install();
