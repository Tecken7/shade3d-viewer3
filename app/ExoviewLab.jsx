// Isolated test of the Case Cloud scene editor. No production records or credentials.
"use client";
import React from "react";
import { createPortal } from "react-dom";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
export default function Lab() {
  const [active, setActive] = React.useState(false);
  React.useEffect(() => setActive(true), []);
  if (!active) return <button style={{ margin: 30 }} onClick={() => setActive(true)}>Otevřít testovací scénu</button>;
  return <SceneCreatorWidget isOpen uiQueue={[]} onClose={() => setActive(false)} />;
}
const buildCaseAttachmentRows = (_, files) => files.map((attachment) => ({ attachment, key: attachment.path }));
function Mini({ att }) {
  if (att.exo) return <span style={{ color: "#d4b8ff", fontSize: 21, fontWeight: 700, letterSpacing: "-.6px" }}>exocad<small style={{ display: "block", textAlign: "center", fontSize: 10, color: "#aaa", marginTop: 6 }}>Exoview HTML</small></span>;
  if (!att.img) return <span style={{ fontSize: 12, overflowWrap: "anywhere" }}>{att.name}</span>;
  return <img alt={att.name} src={att.img} draggable={false} style={{ width: "100%", height: "100%", objectFit: att.photo ? "cover" : "contain", pointerEvents: "none" }} />;
}
function photoPayload(files, cut) {
  const f = files.find((x) => x.photoFile);
  return f ? { ...f, cut } : null;
}
function mini(parent, m) {
  if (!m) return;
  let c = document.createElement("canvas"), g = c.getContext("2d"), n = 288;
  c.width = c.height = n;
  let { p, idx, rgb } = m;
  function paint(a = 0) {
    let pix = g.createImageData(n, n), buf = pix.data, dep = new Float32Array(n * n).fill(Infinity), co = Math.cos(a), si = Math.sin(a);
    let X = new Float32Array(p.length), scale = n * 0.425;
    for (let i = 0; i < p.length; i += 3) {
      X[i] = n / 2 + scale * (p[i] * co + p[i + 2] * si);
      X[i + 1] = n / 2 - p[i + 1] * scale;
      X[i + 2] = scale * (p[i + 2] * co - p[i] * si);
    }
    for (let k = 0; k < idx.length; k += 3) {
      let i = idx[k] * 3, j = idx[k + 1] * 3, l = idx[k + 2] * 3;
      let x = X[i], y = X[i + 1], z = X[i + 2], u = X[j] - x, v = X[j + 1] - y, w = X[j + 2] - z, r = X[l] - x, s = X[l + 1] - y, t = X[l + 2] - z;
      let d = u * s - r * v;
      if (Math.abs(d) < 1e-5) continue;
      let nx = v * t - w * s, ny = w * r - u * t, f = 0.58 + 0.55 * Math.abs((0.3 * nx + 0.4 * ny + 0.86 * d) / Math.sqrt(nx * nx + ny * ny + d * d));
      let R = (rgb ? rgb[i] : 234) * f, G = (rgb ? rgb[i + 1] : 222) * f, B = (rgb ? rgb[i + 2] : 210) * f;
      let x0 = Math.ceil(Math.min(x, X[j], X[l])), x1 = Math.max(x, X[j], X[l]), y1 = Math.max(y, X[j + 1], X[l + 1]);
      for (let b = Math.ceil(Math.min(y, X[j + 1], X[l + 1])); b <= y1; b++) for (let a2 = x0; a2 <= x1; a2++) {
        let h = ((a2 - x) * s - (b - y) * r) / d, q = ((b - y) * u - (a2 - x) * v) / d;
        if (h < 0 || q < 0 || h + q > 1) continue;
        let at = b * n + a2, Z = z + w * h + t * q;
        if (dep[at] <= Z) continue;
        dep[at] = Z;
        at *= 4;
        buf[at] = R;
        buf[at + 1] = G;
        buf[at + 2] = B;
        buf[at + 3] = 255;
      }
    }
    g.putImageData(pix, 0, 0);
  }
  paint();
  return c.toDataURL("image/png");
}
function CaseAttachmentStage({
  stage,
  children
}) {
  const previous = React.useRef({ stage, children });
  const [outgoing, setOutgoing] = React.useState(null);
  React.useLayoutEffect(() => {
    if (previous.current.stage !== stage) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      setOutgoing(reduced ? null : previous.current.children);
    }
    previous.current = { stage, children };
  });
  React.useEffect(() => {
    if (!outgoing) return;
    const timer = window.setTimeout(() => setOutgoing(null), 280);
    return () => clearTimeout(timer);
  }, [outgoing]);
  return <div
    className="case-attachment-stage"
    data-stage={stage}
    style={{
      position: "relative",
      display: "grid",
      minWidth: 0,
      minHeight: 84,
      borderRadius: 8
    }}
  >
            <style>{`
            @keyframes artheticCardEnter {from {opacity:0;transform:translateY(3px)} to {opacity:1;transform:translateY(0)}}
            @keyframes artheticCardLeave {from {opacity:1;transform:translateY(0)} to {opacity:0;transform:translateY(-3px)}}
            .case-stage-current {grid-area:1/1;min-width:0;animation:artheticCardEnter 280ms cubic-bezier(.22,.61,.36,1) both}
            .case-stage-outgoing {grid-area:1/1;min-width:0;z-index:2;pointer-events:none;animation:artheticCardLeave 280ms cubic-bezier(.22,.61,.36,1) both}
            .case-transfer-card {box-shadow:none!important}
            @media(prefers-reduced-motion:reduce) {.case-stage-current,.case-stage-outgoing {animation:none!important}.case-stage-outgoing {display:none}}
        `}</style>
            <div key={stage} className="case-stage-current">
                {children}
            </div>
            {outgoing && <div
    key={`outgoing-${stage}`}
    className="case-stage-outgoing"
    aria-hidden="true"
    ref={(element) => {
      if (element) element.setAttribute("inert", "");
    }}
  >
                    {outgoing}
                </div>}
        </div>;
}
function CaseModelFileIcon() {
  return <svg
    width="36"
    height="36"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{
      color: "#a1a1aa",
      display: "inline-block",
      verticalAlign: "middle",
      flexShrink: 0
    }}
  >
            <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
            <path
    d="m4 7.5 8 4.5 8-4.5M12 12v9M8 5.25l8 4.5M8 18.75v-9l8-4.5"
    opacity=".65"
  />
        </svg>;
}
const getFileName = (att) => {
  if (!att) return "Nezn\xE1m\xFD Model";
  if (typeof att === "string")
    return att.split("/").pop()?.split("?")[0] || "Model";
  const candidate = att.original_name || att.name;
  if (candidate) return candidate;
  if (att.path)
    return String(att.path).replace("DROPBOX:", "").split("/").pop()?.split("?")[0] || "Model";
  return "3D Model";
};
const CASE_CLOUD_DEFAULT_MATERIALS = [
  { color: "#AFA28A", roughness: 0.42, metalness: 0.51 }
];
const CASE_CLOUD_COLOR_PRESETS = [
  "#7F7F7F",
  "#AAA08E",
  "#DAD7D1",
  "#C68787",
  "#728E70",
  "#74849B"
];
const getCaseCloudMaterialStartIndex = (fileName) => {
  const source = String(fileName || "3D Model");
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = hash * 31 + source.charCodeAt(i) | 0;
  }
  return (hash >>> 0) % CASE_CLOUD_DEFAULT_MATERIALS.length;
};
const getCaseCloudDefaultMaterial = (fileName) => CASE_CLOUD_DEFAULT_MATERIALS[getCaseCloudMaterialStartIndex(fileName)];
const getCaseCloudUniqueDefaultMaterial = (fileName, usedColors) => {
  const startIndex = getCaseCloudMaterialStartIndex(fileName);
  for (let offset = 0; offset < CASE_CLOUD_DEFAULT_MATERIALS.length; offset++) {
    const preset = CASE_CLOUD_DEFAULT_MATERIALS[(startIndex + offset) % CASE_CLOUD_DEFAULT_MATERIALS.length];
    if (!usedColors.has(preset.color.toLowerCase())) return preset;
  }
  return CASE_CLOUD_DEFAULT_MATERIALS[startIndex];
};
const getCaseCloudDefaultColor = (fileName) => getCaseCloudDefaultMaterial(fileName).color;
const caseCloudShellStyles = {
  brandButton: {
    width: 118,
    height: 52,
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,.09)",
    background: "linear-gradient(180deg, rgba(18,18,19,.96), rgba(11,11,12,.96))",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,.035), 0 10px 28px rgba(0,0,0,.28)",
    color: "white",
    cursor: "pointer",
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 11,
    padding: "0 10px 0 12px",
    lineHeight: 1,
    transition: "transform 190ms cubic-bezier(.2,.8,.2,1), color 170ms ease, background 180ms ease, border-color 180ms ease, box-shadow 210ms ease"
  },
  brandTextWrap: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center"
  },
  brandArrow: {
    width: 24,
    height: 28,
    flex: "0 0 24px",
    borderLeft: "1px solid rgba(255,255,255,.075)",
    display: "grid",
    placeItems: "center",
    color: "rgba(255,255,255,.54)",
    opacity: 0.82,
    transition: "transform 190ms cubic-bezier(.2,.8,.2,1), color 170ms ease, opacity 170ms ease, border-color 170ms ease"
  },
  brandMain: {
    display: "inline-flex",
    alignItems: "baseline",
    fontSize: 12,
    letterSpacing: ".02em"
  },
  brandArt: {
    fontWeight: 820
  },
  brandHetic: {
    fontWeight: 300
  },
  brandSub: {
    marginTop: 5,
    fontSize: 6.5,
    fontWeight: 700,
    color: "#b6b6bd",
    letterSpacing: ".035em"
  }
};
function normalizeSceneColorHex(value, fallback = "#ffffff") {
  const text = String(value || "").trim();
  const short = text.match(/^#?([0-9a-f]{3})$/i);
  if (short)
    return `#${short[1].split("").map((part) => part + part).join("")}`.toLowerCase();
  const full = text.match(/^#?([0-9a-f]{6})$/i);
  return full ? `#${full[1]}`.toLowerCase() : fallback;
}
function sceneColorHexToRgb(value) {
  const hex = normalizeSceneColorHex(value).slice(1);
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}
function sceneColorRgbToHex({ r, g, b }) {
  const part = (value) => Math.max(0, Math.min(255, Math.round(Number(value) || 0))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}
function sceneColorRgbToHsv({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta > 1e-6) {
    if (max === rn) h = 60 * ((gn - bn) / delta % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}
function sceneColorHsvToRgb({ h, s, v }) {
  const hue = (h % 360 + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(hue / 60 % 2 - 1));
  const m = v - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hue < 60) [rn, gn, bn] = [c, x, 0];
  else if (hue < 120) [rn, gn, bn] = [x, c, 0];
  else if (hue < 180) [rn, gn, bn] = [0, c, x];
  else if (hue < 240) [rn, gn, bn] = [0, x, c];
  else if (hue < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];
  return {
    r: (rn + m) * 255,
    g: (gn + m) * 255,
    b: (bn + m) * 255
  };
}
function ArtheticSceneColorPicker({
  value,
  onChange
}) {
  const initialHex = normalizeSceneColorHex(value);
  const [hsv, setHsv] = React.useState(
    () => sceneColorRgbToHsv(sceneColorHexToRgb(initialHex))
  );
  const [hexDraft, setHexDraft] = React.useState(initialHex.toUpperCase());
  const svRef = React.useRef(null);
  const hueRef = React.useRef(null);
  const lastEmittedHexRef = React.useRef("");
  React.useEffect(() => {
    const normalized = normalizeSceneColorHex(value);
    if (normalized !== lastEmittedHexRef.current) {
      setHsv(sceneColorRgbToHsv(sceneColorHexToRgb(normalized)));
    }
    setHexDraft(normalized.toUpperCase());
    lastEmittedHexRef.current = "";
  }, [value]);
  const emitHsv = React.useCallback(
    (next) => {
      const rawHue = Number(next.h);
      const normalized = {
        h: Math.max(
          0,
          Math.min(360, Number.isFinite(rawHue) ? rawHue : 0)
        ),
        s: Math.max(0, Math.min(1, Number(next.s) || 0)),
        v: Math.max(0, Math.min(1, Number(next.v) || 0))
      };
      setHsv(normalized);
      const nextHex = sceneColorRgbToHex(sceneColorHsvToRgb(normalized));
      setHexDraft(nextHex.toUpperCase());
      lastEmittedHexRef.current = normalizeSceneColorHex(nextHex);
      onChange(nextHex);
    },
    [onChange]
  );
  const updateSvFromPointer = React.useCallback(
    (event) => {
      const element = svRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const s = Math.max(
        0,
        Math.min(
          1,
          (event.clientX - rect.left) / Math.max(1, rect.width)
        )
      );
      const v = 1 - Math.max(
        0,
        Math.min(
          1,
          (event.clientY - rect.top) / Math.max(1, rect.height)
        )
      );
      emitHsv({ ...hsv, s, v });
    },
    [emitHsv, hsv]
  );
  const updateHueFromPointer = React.useCallback(
    (event) => {
      const element = hueRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const ratio = Math.max(
        0,
        Math.min(
          1,
          (event.clientX - rect.left) / Math.max(1, rect.width)
        )
      );
      emitHsv({ ...hsv, h: ratio * 360 });
    },
    [emitHsv, hsv]
  );
  const rgb = sceneColorHsvToRgb(hsv);
  const rgbRounded = {
    r: Math.round(rgb.r),
    g: Math.round(rgb.g),
    b: Math.round(rgb.b)
  };
  const currentHex = sceneColorRgbToHex(rgbRounded);
  const canUseEyeDropper = typeof window !== "undefined" && typeof window.EyeDropper === "function";
  const pickScreenColor = async () => {
    if (!canUseEyeDropper) return;
    try {
      const EyeDropperCtor = window.EyeDropper;
      const eyeDropper = new EyeDropperCtor();
      const result = await eyeDropper.open();
      if (!result?.sRGBHex) return;
      const nextHex = normalizeSceneColorHex(result.sRGBHex);
      setHsv(sceneColorRgbToHsv(sceneColorHexToRgb(nextHex)));
      setHexDraft(nextHex.toUpperCase());
      lastEmittedHexRef.current = nextHex;
      onChange(nextHex);
    } catch (error) {
      if (error?.name !== "AbortError")
        console.warn("[ARTHETIC] EyeDropper failed", error);
    }
  };
  return <div
    style={{
      marginTop: 2,
      padding: 10,
      borderRadius: 11,
      background: "rgba(8,8,8,.96)",
      border: "1px solid rgba(255,255,255,.085)",
      boxShadow: "0 14px 34px rgba(0,0,0,.28)",
      overflow: "hidden"
    }}
  >
            <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 9
    }}
  >
                <div>
                    <div
    style={{
      color: "#d7d7d7",
      fontSize: 9.5,
      fontWeight: 720
    }}
  >
                        Barva modelu
                    </div>
                    <div
    style={{
      color: "#676767",
      fontSize: 8.4,
      marginTop: 1
    }}
  >
                        HEX / PRESETY
                    </div>
                </div>{" "}
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
    style={{
      color: "#8a8a8a",
      fontSize: 9,
      fontVariantNumeric: "tabular-nums"
    }}
  >
                        {currentHex.toUpperCase()}
                    </span>
                    <button
    type="button"
    onClick={pickScreenColor}
    disabled={!canUseEyeDropper}
    title={canUseEyeDropper ? "Kap\xE1tko \u2013 vybrat barvu z obrazovky" : "Kap\xE1tko nen\xED v tomto prohl\xED\u017Ee\u010Di podporovan\xE9"}
    aria-label="Vybrat barvu kapátkem"
    style={{
      width: 25,
      height: 25,
      padding: 0,
      display: "grid",
      placeItems: "center",
      borderRadius: 7,
      border: "1px solid rgba(255,255,255,.09)",
      background: "rgba(255,255,255,.035)",
      color: canUseEyeDropper ? "#cfcfcf" : "#555",
      cursor: canUseEyeDropper ? "pointer" : "not-allowed",
      opacity: canUseEyeDropper ? 1 : 0.45
    }}
  >
                        <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
                            <path d="m19 3 2 2-9.6 9.6-3.1.7.7-3.1L19 3Z" />
                            <path d="m14 6 4 4" />
                            <path d="M6.5 14.5 3 18v3h3l3.5-3.5" />
                        </svg>
                    </button>
                </div>
            </div>

            <div
    ref={svRef}
    onPointerDown={(event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      updateSvFromPointer(event);
    }}
    onPointerMove={(event) => {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId))
        updateSvFromPointer(event);
    }}
    onPointerUp={(event) => {
      try {
        event.currentTarget.releasePointerCapture?.(
          event.pointerId
        );
      } catch {
      }
    }}
    onPointerCancel={(event) => {
      try {
        event.currentTarget.releasePointerCapture?.(
          event.pointerId
        );
      } catch {
      }
    }}
    style={{
      position: "relative",
      height: 118,
      borderRadius: 11,
      overflow: "hidden",
      cursor: "crosshair",
      touchAction: "none",
      background: "#0b0b0b",
      border: "1px solid rgba(255,255,255,.08)",
      boxShadow: "inset 0 0 0 1px rgba(0,0,0,.18)"
    }}
  >
                <span
    style={{
      position: "absolute",
      inset: 1,
      borderRadius: 8,
      pointerEvents: "none",
      background: `linear-gradient(to top, #000 0%, transparent 100%), linear-gradient(to right, #fff 0%, hsl(${hsv.h}, 100%, 50%) 100%)`
    }}
  />
                <span
    style={{
      position: "absolute",
      left: `${hsv.s * 100}%`,
      top: `${(1 - hsv.v) * 100}%`,
      width: 13,
      height: 13,
      borderRadius: "50%",
      border: "2px solid white",
      boxShadow: "0 1px 5px rgba(0,0,0,.8)",
      transform: "translate(-50%, -50%)",
      pointerEvents: "none",
      background: "transparent"
    }}
  />
            </div>

            <div
    ref={hueRef}
    onPointerDown={(event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      updateHueFromPointer(event);
    }}
    onPointerMove={(event) => {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId))
        updateHueFromPointer(event);
    }}
    onPointerUp={(event) => {
      try {
        event.currentTarget.releasePointerCapture?.(
          event.pointerId
        );
      } catch {
      }
    }}
    onPointerCancel={(event) => {
      try {
        event.currentTarget.releasePointerCapture?.(
          event.pointerId
        );
      } catch {
      }
    }}
    style={{
      position: "relative",
      height: 12,
      marginTop: 9,
      borderRadius: 999,
      cursor: "ew-resize",
      touchAction: "none",
      background: "linear-gradient(90deg,#ff3b30 0%,#ffd60a 16.6%,#32d74b 33.3%,#64d2ff 50%,#0a84ff 66.6%,#bf5af2 83.3%,#ff375f 100%)",
      border: "1px solid rgba(255,255,255,.08)"
    }}
  >
                <span
    style={{
      position: "absolute",
      left: `${hsv.h / 360 * 100}%`,
      top: "50%",
      width: 14,
      height: 14,
      borderRadius: "50%",
      background: `hsl(${hsv.h},100%,50%)`,
      border: "2px solid white",
      boxShadow: "0 1px 5px rgba(0,0,0,.7)",
      transform: "translate(-50%, -50%)",
      pointerEvents: "none"
    }}
  />
            </div>

            <div
    style={{
      display: "grid",
      gridTemplateColumns: "minmax(92px, 1fr) minmax(0, 1.7fr)",
      gap: 7,
      marginTop: 10,
      alignItems: "end"
    }}
  >
                <label style={{ minWidth: 0 }}>
                    <span
    style={{
      display: "block",
      color: "#666",
      fontSize: 8,
      fontWeight: 700,
      marginBottom: 4
    }}
  >
                        HEX
                    </span>
                    <input
    value={hexDraft}
    onChange={(event) => {
      const text = event.target.value.toUpperCase();
      setHexDraft(text);
      if (/^#?[0-9A-F]{6}$/.test(text)) {
        const nextHex = normalizeSceneColorHex(text);
        setHsv(
          sceneColorRgbToHsv(
            sceneColorHexToRgb(nextHex)
          )
        );
        onChange(nextHex);
      }
    }}
    onBlur={() => setHexDraft(
      normalizeSceneColorHex(value).toUpperCase()
    )}
    spellCheck={false}
    style={{
      width: "100%",
      height: 29,
      boxSizing: "border-box",
      borderRadius: 7,
      border: "1px solid rgba(255,255,255,.085)",
      background: "rgba(255,255,255,.035)",
      color: "#e5e5e5",
      padding: "0 8px",
      outline: "none",
      fontSize: 9,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      textTransform: "uppercase"
    }}
  />
                </label>

                <div style={{ minWidth: 0 }}>
                    <span
    style={{
      display: "block",
      color: "#666",
      fontSize: 8,
      fontWeight: 700,
      marginBottom: 4
    }}
  >
                        PRESETY
                    </span>
                    <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
      gap: 5,
      height: 29,
      alignItems: "center"
    }}
  >
                        {CASE_CLOUD_COLOR_PRESETS.map((preset) => {
    const normalizedPreset = normalizeSceneColorHex(preset);
    const isActive = normalizedPreset === normalizeSceneColorHex(currentHex);
    return <button
      key={preset}
      type="button"
      title={preset}
      aria-label={`Pou\u017E\xEDt barvu ${preset}`}
      aria-pressed={isActive}
      onClick={() => {
        setHsv(
          sceneColorRgbToHsv(
            sceneColorHexToRgb(
              normalizedPreset
            )
          )
        );
        setHexDraft(
          normalizedPreset.toUpperCase()
        );
        lastEmittedHexRef.current = normalizedPreset;
        onChange(normalizedPreset);
      }}
      style={{
        width: "100%",
        maxWidth: 24,
        minWidth: 0,
        aspectRatio: "1 / 1",
        justifySelf: "center",
        padding: 0,
        borderRadius: 6,
        border: isActive ? "2px solid rgba(255,255,255,.92)" : "1px solid rgba(255,255,255,.13)",
        background: preset,
        cursor: "pointer",
        boxShadow: isActive ? "0 0 0 2px rgba(255,255,255,.10), inset 0 0 0 1px rgba(0,0,0,.18)" : "inset 0 0 0 1px rgba(0,0,0,.16)",
        transform: isActive ? "scale(1.04)" : "scale(1)",
        transition: "transform .14s ease, border-color .14s ease, box-shadow .14s ease"
      }}
    />;
  })}
                    </div>
                </div>
            </div>
        </div>;
}

function cleanFolders(groups, files) {
  const available = new Set(files.map(f => f.path));
  return groups.flatMap(group => {
    const paths = group.paths.filter(path => available.delete(path));
    return paths.length > 1 ? [{ ...group, paths }] : [];
  });
}

function linkFolders(groups, source, target) {
  if (source === target) return groups;
  const destination = groups.find(g => g.paths.includes(target));
  if (destination?.paths.includes(source)) return groups;
  const next = groups.map(g => ({ ...g, paths: g.paths.filter(p => p !== source) }))
    .filter(g => g.paths.length > 1);
  if (!target) return next;
  if (destination) return next.map(g => g.id === destination.id
    ? { ...g, paths: [...g.paths, source] } : g);
  let id = 1;
  while (groups.some(g => g.id === id || g.name === "Složka " + id)) id++;
  return [...next, { id, name: "Složka " + id, paths: [target, source], closed: false }];
}

function readFolders(saved, files) {
  if (!Array.isArray(saved)) return [];
  return cleanFolders(saved.slice(0, files.length).flatMap((g, i) =>
    Array.isArray(g?.indices) ? [{
      id: i + 1, name: typeof g.name === "string" && g.name.trim() ? g.name.trim().slice(0,48) : "Složka " + (i+1),
      closed: g.closed === true,
      paths: g.indices.filter(Number.isInteger).map(j => files[j]?.path)
    }] : []), files);
}

function writeFolders(groups, files) {
  return cleanFolders(groups, files).map(({name, closed, paths}) => ({
    name, closed, indices: paths.map(p => files.findIndex(f => f.path === p))
  }));
}

function SceneFolderList({files, folders, update, dropProps, colors, visible, paint, show, children}) {
  const [picker, setPicker] = React.useState(null);
  const rendered = new Set();
  function item(file, inside) {
    return <div key={file.path} className="cc-leaf" {...dropProps(file)}>
      {children(file,files.indexOf(file),inside)}
      {inside && <button className="cc-out" title="Vyjmout ze složky" aria-label={"Vyjmout ze složky " + getFileName(file)}
        onClick={() => update(gs => linkFolders(gs,file.path,null))}>↗</button>}
    </div>;
  }
  return <><style>{`
    .cc-leaf,.cc-folder{position:relative;min-width:0;border-radius:12px}
    .cc-folder{background:#ffffff08;border:1px solid #ffffff1c;padding:8px}
    .cc-head{display:flex;align-items:center;gap:5px}
    .cc-head button,.cc-out{display:grid;place-items:center;flex:none;width:26px;height:25px;border:1px solid #ffffff14;background:#ffffff06;border-radius:7px;color:#ccc;padding:0;transition:.18s}
    .cc-head button:hover,.cc-out:hover{background:#ffffff19;color:white}
    .cc-head button:first-child{width:37px;display:flex;justify-content:center;gap:3px;background:none;border:none}
    .cc-head input{min-width:0;flex:1;background:none;border:0;border-radius:5px;color:#eee;font:600 12px Inter,sans-serif;padding:5px}
    .cc-head input:focus{background:#ffffff12;outline:1px solid #ffffff40}
    .cc-head small{color:#aaa;font:11px Inter,sans-serif;margin-right:3px}
    .cc-grip{color:#888;font-size:14px;user-select:none}
    .cc-out{position:absolute;right:9px;top:11px;width:23px;height:23px}
    .cc-contents{display:grid;gap:7px;margin:9px 0 0 8px;padding-left:7px;border-left:1px solid #ffffff20}
    .case-scene-editor [data-cc-over]{outline:1px solid #97bcff!important;outline-offset:-2px;background:#6199ff24!important}
    .cc-badge{position:absolute;top:8px;left:8px;font-size:10px;padding:4px 6px;border-radius:6px;max-width:65%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#25262be8;color:#ddd;pointer-events:none}
  `}</style>
  {files.map(file => {
    const g = folders.find(group => group.paths.includes(file.path));
    if (!g) return item(file,false);
    if (rendered.has(g.id)) return null;
    rendered.add(g.id);
    const members = g.paths.map(p => files.find(f => f.path === p));
    const names = members.map(getFileName);
    const shown = names.some(n => visible[n] !== false);
    const tint = members.filter(f => !f.photo).map(getFileName);
    const color = colors[tint[0]] || getCaseCloudDefaultColor(tint[0] || "");
    const edit = changes => update(gs => gs.map(x => x.id === g.id ? {...x,...changes} : x));
    return <div key={"group"+g.id} className="cc-folder" {...dropProps(file)}>
      <div className="cc-head">
        <button aria-expanded={!g.closed} title={g.closed?"Rozbalit složku":"Sbalit složku"} onClick={()=>edit({closed:!g.closed})}>
          {g.closed?"›":"⌄"}<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 5Q3 4 5 4H10L13 7H20Q21 7 21 9V18Q21 20 19 20H5Q3 20 3 18Z"/></svg>
        </button>
        <input aria-label="Název složky" maxLength={48} value={g.name} onChange={e=>edit({name:e.target.value})}
          onBlur={()=>edit({name:g.name.trim() || "Složka "+g.id})} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}} />
        <small>{names.length}</small>
        {!!tint.length && <button title="Barva celé složky" aria-expanded={picker===g} onClick={()=>setPicker(picker===g?null:g)}>
          <span style={{background:color,width:16,height:14,borderRadius:4}}/></button>}
        <button title={shown?"Skrýt složku":"Zobrazit složku"} onClick={()=>show(names,!shown)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12Q12 -4 23 12Q12 28 1 12Z"/><circle cx="12" cy="12" r="3"/>{!shown&&<path d="M2 2L22 22"/>}</svg>
        </button>
        <button title="Rozpustit složku a ponechat soubory" onClick={()=>update(gs=>gs.filter(x=>x.id!==g.id))}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 6l2-2a5 5 0 017 7l-2 2M14 18l-2 2a5 5 0 01-7-7l2-2M3 3l18 18"/></svg>
        </button>
      </div>
      {picker===g && <ArtheticSceneColorPicker value={color} onChange={v=>paint(tint,v)}/>}
      {!g.closed && <div className="cc-contents">{members.map(f=>item(f,true))}</div>}
    </div>;
  })}</>;
}

function SceneFilePicker({
  dropProps, grab, folderName,
  files,
  archives,
  selected,
  dicom,
  dicomPreviews = {},
  onSelect,
  onDicom,
  onUpload,
  supabase,
  caseId,
  queue,
  uploadIds = {},
  uploadOrder = [],
  getName,
  onSceneDragStart,
  onSceneDragEnd
}) {
  const [dragging, setDragging] = React.useState(false);
  const depth = React.useRef(0);
  const input = React.useRef(null);
  const dragPreview = React.useRef(null);
  const clearDragPreview = React.useCallback(() => {
    dragPreview.current?.remove();
    dragPreview.current = null;
  }, []);
  React.useEffect(() => clearDragPreview, [clearDragPreview]);
  const startCardDrag = (event, attachment, kind) => {
    event.stopPropagation();
    clearDragPreview();
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-arthetic-scene-file", kind);
    event.dataTransfer.setData(
      "text/plain",
      kind === "dicom" ? "CT" : "3D model"
    );
    const preview = document.createElement("canvas");
    preview.width = preview.height = 112;
    preview.style.cssText = "position:fixed;left:-200px;top:0;width:112px;height:112px;pointer-events:none";
    const context = preview.getContext("2d");
    if (context) {
      context.fillStyle = "#17191a";
      context.beginPath();
      context.roundRect(0, 0, 112, 112, 12);
      context.fill();
      context.strokeStyle = "#92b69b";
      context.lineWidth = 2;
      context.strokeRect(1, 1, 110, 110);
      const picture = event.currentTarget.querySelector(
        ".scene-file-picture"
      );
      const image = picture?.querySelector("img");
      let painted = false;
      if (picture && image?.complete && image.naturalWidth) {
        const box = picture.getBoundingClientRect(), pixels = image.getBoundingClientRect();
        if (pixels.width > 0 && pixels.height > 0) {
          try {
            context.drawImage(
              image,
              Math.max(
                0,
                (box.left - pixels.left) * image.naturalWidth / pixels.width
              ),
              Math.max(
                0,
                (box.top - pixels.top) * image.naturalHeight / pixels.height
              ),
              box.width * image.naturalWidth / pixels.width,
              box.height * image.naturalHeight / pixels.height,
              8,
              8,
              96,
              96
            );
            painted = true;
          } catch {
          }
        }
      }
      if (!painted) {
        context.fillStyle = "#dce5de";
        context.font = "600 22px sans-serif";
        context.textAlign = "center";
        context.fillText(kind === "dicom" ? "CT" : "3D", 56, 64);
      }
      document.body.appendChild(preview);
      dragPreview.current = preview;
      event.dataTransfer.setDragImage(preview, 56, 56);
    }
    onSceneDragStart?.(attachment, kind);
  };
  const endCardDrag = () => {
    clearDragPreview();
    onSceneDragEnd?.();
  };
  const supported = (name) => /\.(stl|obj|ply|zip|html?)$/i.test(name);
  const resetDrag = React.useCallback(() => {
    depth.current = 0;
    setDragging(false);
  }, []);
  React.useEffect(() => {
    window.addEventListener("dragend", resetDrag);
    window.addEventListener("drop", resetDrag);
    window.addEventListener("blur", resetDrag);
    return () => {
      window.removeEventListener("dragend", resetDrag);
      window.removeEventListener("drop", resetDrag);
      window.removeEventListener("blur", resetDrag);
    };
  }, [resetDrag]);
  const canDrop = (transfer) => {
    const incoming = Array.from(transfer.files);
    if (incoming.length)
      return incoming.some((file) => supported(file.name));
    return Array.from(transfer.items).some(
      (item) => item.kind === "file" && (!item.type || /^(model\/|application\/(zip|x-zip-compressed|octet-stream|sla))/.test(
        item.type
      ))
    );
  };
  const upload = (incoming) => {
    const accepted = Array.from(incoming).filter(
      (file) => supported(file.name)
    );
    if (accepted.length) {
      const transfer = new DataTransfer();
      accepted.forEach((file) => transfer.items.add(file));
      onUpload(transfer.files);
    }
  };
  const rows = buildCaseAttachmentRows(
    queue.filter((item) => supported(item.name || "")),
    [...files, ...archives],
    uploadIds,
    uploadOrder
  );
  return <section
    className="scene-file-zone"
    aria-label="Soubory scény"
    onDragEnter={(event) => {
      if (!canDrop(event.dataTransfer)) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current++;
      setDragging(true);
    }}
    onDragOver={(event) => {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = canDrop(event.dataTransfer) ? "copy" : "none";
    }}
    onDragLeave={(event) => {
      event.stopPropagation();
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setDragging(false);
    }}
    onDrop={(event) => {
      event.preventDefault();
      event.stopPropagation();
      resetDrag();
      upload(event.dataTransfer.files);
    }}
  >
            <div className="scene-files-heading">
                <span>SOUBORY SCÉNY</span>
                <button
    type="button"
    className="scene-add-files"
    onClick={() => input.current?.click()}
    aria-label="Přidat 3D soubory, Exoview HTML nebo uložený ZIP"
    title="Přidat soubory"
  >
                    <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    aria-hidden="true"
  >
                        <path d="M12 5v14M5 12h14" />
                    </svg>
                </button>
            </div>
            <input
    ref={input}
    type="file"
    multiple
    accept=".stl,.obj,.ply,.html,.htm,.zip"
    hidden
    onChange={(event) => {
      if (event.target.files) upload(event.target.files);
      event.target.value = "";
    }}
  />
            <div className="scene-files-grid">
                {rows.map((row) => {
    const att = row.attachment;
    const item = row.queue;
    const kind = att && archives.some(
      (archive) => (archive.path || archive) === (att.path || att)
    ) ? "dicom" : "3d";
    const key = att && (att.path || att);
    const name = att ? getName(att) : item.name;
    const checked = att && (kind === "dicom" ? !!dicom && (dicom.path || dicom) === key : selected.some(
      (file) => (file.path || file) === key
    ));
    const uploading = item?.status === "uploading";
    const failed = item?.status === "error";
    const progress = Math.max(
      0,
      Math.min(100, Number(item?.progress) || 0)
    );
    const status = failed ? "Nahr\xE1v\xE1n\xED se nezda\u0159ilo" : uploading ? `${Math.round(progress)} %` : item?.status === "waiting" ? "Ve front\u011B" : "P\u0159ipravuji\u2026";
    return <div key={row.key} className="scene-file-slot">
                            <div className="scene-file-slot-inner">
                                <CaseAttachmentStage
      stage={att ? "ready" : item.status}
    >
                                    {att ? <label
      className={`scene-file-card${checked ? " is-selected" : ""}`}
      title={name}
      {...(kind === "dicom" || att.exo ? {
        draggable:true, onDragStart:event=>startCardDrag(event,att,kind), onDragEnd:endCardDrag
      } : {...dropProps(att),...grab(att,true)})}
    >
      {folderName(att) && <span className="cc-badge">{folderName(att)}</span>}
                                            <input
      type="checkbox"
      aria-label={kind === "dicom" ? `CT: ${name}` : name}
      checked={att.exo ? att.active : !!checked}
      onChange={(event) => {
        if (att.exo) {
          att.open();
          return;
        } else if (kind === "dicom")
          onDicom(
            checked ? null : att
          );
        else {
          const checked2 = event.target.checked;
          onSelect(
            (previous) => checked2 ? [
              ...previous,
              att
            ] : previous.filter(
              (file) => (file.path || file) !== key
            )
          );
        }
      }}
    />
                                            <span
      className={`scene-file-picture${kind === "dicom" ? " scene-ct-picture" : ""}`}
      aria-hidden="true"
    >
                                                {kind === "dicom" ? dicomPreviews[key] ? <img
      src={dicomPreviews[key]}
      alt=""
      draggable={false}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        borderRadius: 8
      }}
    /> : <>
                                                            <svg
      width="46"
      height="46"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
                                                                <rect
      x="7"
      y="6"
      width="34"
      height="31"
      rx="9"
    />
                                                                <circle
      cx="24"
      cy="21"
      r="10"
    />
                                                                <path d="M20 21h8M24 17v8M17 37v5h14v-5M19 31h10" />
                                                            </svg>
                                                            <span>CT</span>
                                                        </> : <Mini att={att} />}
                                            </span>
                                        </label> : <div
      className={`scene-file-card scene-upload-card${failed ? " is-error" : ""}`}
      title={failed ? item.errorText || name : name}
      aria-label={`${name}: ${status}`}
      aria-busy={!failed}
    >
                                            <div className="scene-file-picture scene-upload-picture">
                                                <span
      className="scene-upload-icon"
      aria-hidden="true"
    >
                                                    <CaseModelFileIcon />
                                                </span>
                                                <span
      className="scene-upload-status"
      role="status"
    >
                                                    {status}
                                                </span>
                                                {!failed && <div
      className={`scene-upload-track${uploading ? "" : " is-indeterminate"}`}
      role="progressbar"
      aria-label={`Nahr\xE1v\xE1n\xED ${name}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={uploading ? progress : void 0}
    >
                                                        <span
      style={{
        width: uploading ? `${progress}%` : "40%"
      }}
    />
                                                    </div>}
                                            </div>
                                        </div>}
                                </CaseAttachmentStage>
                            </div>
                        </div>;
  })}
            </div>
            {!rows.length && <button
    type="button"
    className="scene-empty-files"
    onClick={() => input.current?.click()}
  >
                    Přidejte první sken nebo CT data
                    <span>STL, OBJ, PLY · DICOM ZIP</span>
                </button>}

            <div
    className={`scene-drop-overlay${dragging ? " is-visible" : ""}`}
    aria-hidden={!dragging}
  >
                <span>
                    + Přetáhněte soubory sem
                    <small>STL, OBJ, PLY · DICOM ZIP</small>
                </span>
            </div>
        </section>;
}
const sceneEditorStyles = `
.case-scene-editor {overflow:hidden;isolation:isolate}
.case-scene-editor * {box-sizing:border-box}
.scene-canvas-drop {position:absolute;inset:10px 10px 10px min(400px,100vw);z-index:5;display:grid;place-items:center;border:1px dashed rgba(189,236,200,.55);border-radius:14px;background:rgba(87,135,98,.06);color:#d4efdc}
.scene-canvas-drop>span {padding:14px 20px;border:1px solid rgba(189,236,200,.25);border-radius:12px;background:rgba(12,18,14,.88);backdrop-filter:blur(18px);pointer-events:none;font-size:13px}
.scene-editor-panel {max-width:calc(100vw - 20px)}
.case-scene-editor .scene-editor-scroll {min-height:0;scrollbar-width:none;overscroll-behavior:contain}
.case-scene-editor .scene-editor-scroll::-webkit-scrollbar {display:none;width:0;height:0}
.case-scene-editor .scene-section-scroll {scrollbar-width:thin;scrollbar-color:rgba(170,177,172,.5) transparent;overscroll-behavior:contain}
.case-scene-editor .scene-section-scroll::-webkit-scrollbar {display:block;width:5px;height:5px}
.case-scene-editor .scene-section-scroll::-webkit-scrollbar-track {background:transparent}
.case-scene-editor .scene-section-scroll::-webkit-scrollbar-thumb {background:rgba(170,177,172,.42);border-radius:999px}
.case-scene-editor .scene-section-scroll::-webkit-scrollbar-thumb:hover {background:rgba(190,199,192,.7)}
.scene-file-zone {position:relative;min-width:0;container-type:inline-size}
.scene-files-heading {display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;font-size:12px;font-weight:600;color:#aaa}
.scene-add-files,.scene-editor-back {border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.04);color:#ddd;border-radius:9px;cursor:pointer;transition:background .18s,border-color .18s}
.scene-add-files {width:30px;height:30px;padding:0;display:grid;place-items:center;flex-shrink:0}
.scene-add-files:hover,.scene-editor-back:hover {background:rgba(255,255,255,.10);border-color:rgba(255,255,255,.25)}
.scene-files-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@container(min-width:345px) {.scene-files-grid {grid-template-columns:repeat(3,minmax(0,1fr))}}
.scene-file-card {user-select:none;-webkit-user-select:none;position:relative;min-width:0;display:flex;flex-direction:column;padding:8px;gap:5px;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:rgba(255,255,255,.025);cursor:grab;transition:background .2s,border-color .2s,box-shadow .2s}
.scene-file-card:active {cursor:grabbing}
.scene-file-card:hover {background:rgba(255,255,255,.065);border-color:rgba(255,255,255,.20)}
.scene-file-card.is-selected {border-color:rgba(255,255,255,.55);background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.04)}
.scene-file-card:has(>input:focus-visible) {outline:2px solid #ededed;outline-offset:3px}
.scene-file-card>input:focus {outline:none}
.scene-file-card>input {position:absolute;top:10px;right:10px;z-index:2;width:14px;height:14px;margin:0;appearance:none;border:1px solid rgba(255,255,255,.25);border-radius:4px;background:rgba(12,12,14,.8);display:grid;place-items:center;cursor:pointer}
.scene-file-card>input:checked {background:#ededed;border-color:#ededed}
.scene-file-card>input:checked::after {content:"";width:7px;height:4px;border-left:1.5px solid #181818;border-bottom:1.5px solid #181818;transform:translateY(-1px) rotate(-45deg)}
.scene-file-picture img {-webkit-user-drag:none;user-select:none}
.scene-file-picture {display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1;overflow:hidden;border-radius:8px;background:rgba(0,0,0,.22)}
.scene-file-picture>.case-attachment-thumbnail {width:100%!important;height:100%!important;border:0!important;border-radius:8px!important;background:transparent!important}
.scene-file-name {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:11px;line-height:1.4;min-height:31px;color:#e4e4e7}
.scene-file-kind {font-size:9px;color:#84848e;letter-spacing:.05em}
.scene-ct-picture {flex-direction:column;gap:5px;color:#c5c5cc;font-size:10px;letter-spacing:.12em}
.scene-drop-overlay {position:absolute;inset:40px -4px -4px;border:1px dashed #ededed;border-radius:13px;display:flex;align-items:center;justify-content:center;background:rgba(17,17,17,.88);backdrop-filter:blur(12px);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s,visibility .18s;z-index:4;text-align:center;font-size:14px;color:#eeeeee}
.scene-drop-overlay.is-visible {opacity:1;visibility:visible}
.scene-drop-overlay small,.scene-empty-files span {display:block;margin-top:7px;font-size:11px;color:#929c96}
.scene-empty-files {width:100%;min-height:130px;padding:16px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.025);color:#ccc;cursor:pointer}

.scene-files-grid {align-items:start}
.scene-file-slot {display:grid;grid-template-rows:1fr;min-width:0;animation:sceneFileReveal .38s cubic-bezier(.2,.75,.25,1) both}
.scene-file-slot-inner {min-height:0;overflow:hidden;border-radius:12px;padding:1px}
.scene-upload-card {cursor:default;border-color:rgba(255,255,255,.22);box-shadow:0 0 12px rgba(255,255,255,.035)}
.scene-upload-picture {flex-direction:column;gap:12px;padding:14px;color:#b6b8bd}
.scene-upload-icon {display:grid;place-items:center;opacity:.65}
.scene-upload-icon svg {width:36px;height:36px}
.scene-upload-status {font-size:10px;font-variant-numeric:tabular-nums;color:#bfc1c6;text-align:center}
.scene-upload-track {height:3px;width:100%;max-width:100px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.scene-upload-track>span {display:block;height:100%;position:relative;border-radius:inherit;background:linear-gradient(90deg,#73737c,#fafafa);transition:width .22s ease}
.scene-upload-track>span::after {content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.55) 50%,transparent 80%);animation:sceneUploadShimmer 1.8s ease-in-out infinite}
.scene-upload-track.is-indeterminate>span {animation:sceneUploadPending 1.5s ease-in-out infinite}
.scene-upload-card.is-error {border-color:rgba(212,142,132,.45)}
.scene-upload-card.is-error .scene-upload-status {color:#d7a69f}
@keyframes sceneFileReveal {from {grid-template-rows:0fr;opacity:0;transform:translateY(8px) scale(.97)}to {grid-template-rows:1fr;opacity:1;transform:none}}
@keyframes sceneUploadShimmer {from {transform:translateX(-100%)}to {transform:translateX(100%)}}
@keyframes sceneUploadPending {0%,100% {transform:translateX(-100%)}50% {transform:translateX(250%)}}
@media(prefers-reduced-motion:reduce) {.scene-file-slot,.scene-upload-track>span,.scene-upload-track>span::after {animation:none;transition:none}}


.scene-save-button {position:relative;overflow:hidden;transition:transform 160ms cubic-bezier(.2,.8,.2,1),filter 160ms ease,background 160ms ease,border-color 160ms ease,box-shadow 180ms ease,color 160ms ease}
.scene-save-button:not(:disabled) {box-shadow:0 8px 22px rgba(37,99,235,.25),inset 0 1px 0 rgba(255,255,255,.16)}
.scene-save-button:hover:not(:disabled) {filter:brightness(1.10);transform:translateY(-1px)}
.scene-save-button:active:not(:disabled) {transform:translateY(0) scale(.975)}
.scene-save-button::after {content:"";position:absolute;top:-70%;left:-70%;width:42%;height:240%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.18),transparent);transform:rotate(18deg);transition:left 480ms ease;pointer-events:none}
.scene-save-button:hover:not(:disabled)::after {left:135%}
.scene-save-button:focus-visible {outline:2px solid #ededed;outline-offset:3px}


.scene-editor-header {position:relative;height:76px;flex:0 0 auto;border-bottom:1px solid rgba(255,255,255,.07);transition:height .28s cubic-bezier(.2,.75,.25,1)}
.scene-editor-title {position:absolute;left:140px;right:54px;top:50%;transform:translateY(-50%);margin:0;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .15s,visibility .15s}
.scene-panel-toggle {position:absolute;right:6px;top:19px;width:44px;height:38px;padding:0;display:grid;place-items:center;border:0;border-radius:8px;background:transparent;color:#bdbdbd;cursor:pointer;transition:background .15s,color .15s,top .28s ease}
.scene-panel-toggle:hover {background:rgba(255,255,255,.065);color:#fff}
.scene-panel-toggle:focus-visible,.scene-header-brand:focus-visible {outline:2px solid #b5d6c2;outline-offset:-2px}
.scene-header-brand {opacity:1;visibility:visible}
.scene-header-brand:hover:not(:disabled) {transform:translateX(-2px);border-color:rgba(255,255,255,.145)!important;background:linear-gradient(180deg,rgba(27,27,29,.98),rgba(14,14,15,.98))!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.045),0 12px 28px rgba(0,0,0,.31)!important}
.scene-header-brand:hover .case-cloud-brand-arrow {transform:translateX(-2px);color:#fff!important;opacity:1!important}
.scene-header-brand:active:not(:disabled) {transform:translateX(-1px) scale(.975)}
.scene-editor-panel .scene-editor-scroll,.scene-editor-footer {width:378px;max-width:calc(100vw - 22px);opacity:1;visibility:visible;transition:opacity .18s ease,visibility .18s ease}
.scene-editor-panel.is-collapsed .scene-editor-header {height:50px;border-bottom-color:transparent}
.scene-editor-panel.is-collapsed .scene-panel-toggle {top:6px}
.scene-editor-panel.is-collapsed .scene-header-brand,.scene-editor-panel.is-collapsed .scene-editor-title,.scene-editor-panel.is-collapsed .scene-editor-scroll,.scene-editor-panel.is-collapsed .scene-editor-footer {opacity:0;visibility:hidden;pointer-events:none}

@media(prefers-reduced-motion:reduce) {.case-scene-editor * {transition:none!important}}
`;
function useSceneEmptyHintLifecycle({ active, iframeUrl, iframeRef }) {
  const [ready, setReady] = React.useState(false);
  const restartRef = React.useRef(null);
  const onLoad = React.useCallback(() => restartRef.current?.(), []);
  React.useLayoutEffect(() => {
    setReady(false);
    if (!active) {
      restartRef.current = null;
      return;
    }
    let disposed = false;
    let session = "";
    let acknowledged = false;
    let retry = null;
    let settle = null;
    let frame = 0;
    const origin = new URL(iframeUrl, window.location.href).origin;
    const clearPending = () => {
      if (retry !== null) window.clearInterval(retry);
      if (settle !== null) window.clearTimeout(settle);
      window.cancelAnimationFrame(frame);
      retry = settle = null;
    };
    const hello = () => iframeRef.current?.contentWindow?.postMessage({
      type: "ARTHETIC_VIEWER_HELLO",
      protocolVersion: 1,
      session
    }, origin);
    const restart = () => {
      clearPending();
      acknowledged = false;
      setReady(false);
      session = "scene-empty-hint-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      hello();
      retry = window.setInterval(hello, 300);
    };
    const receive = (event) => {
      if (disposed || acknowledged || event.source !== iframeRef.current?.contentWindow || event.origin !== origin || event.data?.type !== "ARTHETIC_VIEWER_READY" || event.data?.protocolVersion !== 1 || event.data?.session !== session) return;
      acknowledged = true;
      if (retry !== null) window.clearInterval(retry);
      retry = null;
      const generation = session;
      const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700;
      settle = window.setTimeout(() => {
        frame = window.requestAnimationFrame(() => {
          frame = window.requestAnimationFrame(() => {
            if (!disposed && session === generation) setReady(true);
          });
        });
      }, delay);
    };
    window.addEventListener("message", receive);
    restartRef.current = restart;
    restart();
    return () => {
      disposed = true;
      clearPending();
      window.removeEventListener("message", receive);
      if (restartRef.current === restart) restartRef.current = null;
    };
  }, [active, iframeUrl, iframeRef]);
  return { ready: active && ready, onLoad };
}
function SceneCreatorWidget({
  supabase,
  attachments,
  uiQueue,
  attachmentUploadIds = {},
  uploadCardOrder = [],
  isOpen,
  editUrl,
  labCaseId,
  onClose,
  onSceneSaved,
  onUploadRequested,
  onNotify
}) {
  const [scenePanelCollapsed, setScenePanelCollapsed] = React.useState(false);
  const scenePanelId = React.useId();
  const sceneDragRef = React.useRef(null);
  const [draggedSceneFile, setDraggedSceneFile] = React.useState(null);
  React.useEffect(() => {
    if (!isOpen) {
      sceneDragRef.current = null;
      setDraggedSceneFile(null);
    }
  }, [isOpen]);
  const finishSceneDrag = React.useCallback(() => {
    sceneDragRef.current = null;
    setDraggedSceneFile(null);
  }, []);
  React.useEffect(() => {
    window.addEventListener("dragend", finishSceneDrag);
    window.addEventListener("blur", finishSceneDrag);
    return () => {
      window.removeEventListener("dragend", finishSceneDrag);
      window.removeEventListener("blur", finishSceneDrag);
    };
  }, [finishSceneDrag]);
  const dropIntoScene = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!sceneDragRef.current) return;
    const { attachment, kind } = sceneDragRef.current;
    finishSceneDrag();
    if (attachment.exo) {
      attachment.open();
      return;
    }
    if (kind === "dicom") {
      setSelectedDicom(attachment);
      setDicomSettings((previous) => ({
        ...previous,
        viewMode: "only2d",
        visible: true
      }));
    } else {
      setSelectedFiles(
        (previous) => previous.some(
          (file) => (file.path || file) === (attachment.path || attachment)
        ) ? previous : [...previous, attachment]
      );
    }
  };
  const [busy, setBusy] = React.useState(false);
  const [statusText, setStatusText] = React.useState("");
  const [saveProgress, setSaveProgress] = React.useState(0);
  const [saveComplete, setSaveComplete] = React.useState(false);
  const iframeRef = React.useRef(null);
  const [ctCardExpanded, setCtCardExpanded] = React.useState(false);
  const [liveReady, setLiveReady] = React.useState(false);
  const [viewerAlignmentActive, setViewerAlignmentActive] = React.useState(false);
  const [viewerTrimActive, setViewerTrimActive] = React.useState(false);
  const [viewerRepairActive, setViewerRepairActive] = React.useState(false);
  const [viewerModelBuilderActive, setViewerModelBuilderActive] = React.useState(false);
  const viewerWorkspaceActive = viewerAlignmentActive || viewerTrimActive || viewerRepairActive || viewerModelBuilderActive;
  const alignmentSaveKeysRef = React.useRef(/* @__PURE__ */ new Set());
  const trimSaveKeysRef = React.useRef(/* @__PURE__ */ new Set());
  const repairSaveKeysRef = React.useRef(/* @__PURE__ */ new Set());
  const pendingDerivedFlushRequestRef = React.useRef(null);
  const derivedFlushFallbackTimerRef = React.useRef(null);
  const [selectedFiles, setSelectedFiles] = React.useState([]);
  const [folders, setFolders] = React.useState([]);

  const gesture = React.useRef(null);
  const skipClick = React.useRef(0);
  const cancelGesture = React.useCallback(() => {
    const drag = gesture.current;
    if (!drag) return;
    drag.over?.removeAttribute("data-cc-over");
    drag.badge?.remove();
    gesture.current = null;
    if (drag.badge) finishSceneDrag();
  },[finishSceneDrag]);
  React.useEffect(() => {
    window.addEventListener("blur",cancelGesture);
    return () => {
      window.removeEventListener("blur",cancelGesture);
      cancelGesture();
    };
  },[cancelGesture]);
  React.useEffect(() => {
    setFolders(gs => gs.every(g => g.paths.every(p => selectedFiles.some(f=>f.path===p))) ? gs : cleanFolders(gs,selectedFiles));
  },[selectedFiles]);
  const activeFolders = React.useMemo(() => folders.filter(g => g.paths.every(p => selectedFiles.some(f=>f.path===p))),[folders,selectedFiles]);

  function dropProps(target) {
    return {"data-cc-path":target.path};
  }
  function grab(file,thumbnail=false) {
    function hit(e) {
      const el = document.elementFromPoint(e.clientX,e.clientY);
      const node = el?.closest("[data-cc-path]");
      const target = node && valid3DFiles.find(x=>x.path===node.dataset.ccPath);
      if (target && !target.exo && target.path!==file.path &&
          !folders.some(g=>g.paths.includes(file.path)&&g.paths.includes(target.path)))
        return {node,target};
      return {canvas:thumbnail && !!el?.closest(".scene-canvas-drop")};
    }
    return {
      draggable:false,
      onDragStart:e=>e.preventDefault(),
      onPointerDown(e) {
        if (e.button!==0 || !e.isPrimary || e.target.closest("input,button")) return;
        skipClick.current=0;
        gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e) {
        const d=gesture.current;
        if (!d || d.id!==e.pointerId) return;
        if (!d.badge) {
          if (Math.hypot(e.clientX-d.x,e.clientY-d.y)<6) return;
          d.badge=document.createElement("div");
          d.badge.textContent=getFileName(file);
          d.badge.style.cssText="position:fixed;pointer-events:none;z-index:2147483647;top:0;left:0;padding:9px 13px;border:1px solid #ffffff44;background:#1f2025ed;color:white;box-shadow:0 6px 18px #0006;border-radius:10px;font:600 12px Inter,sans-serif;max-width:230px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
          document.body.appendChild(d.badge);
          if (thumbnail) setDraggedSceneFile({attachment:file,kind:"model"});
        }
        d.badge.style.transform="translate("+(e.clientX+12)+"px,"+(e.clientY+12)+"px)";
        const {node}=hit(e);
        if (node!==d.over) {
          d.over?.removeAttribute("data-cc-over");
          d.over=node;
          node?.setAttribute("data-cc-over","");
        }
      },
      onPointerUp(e) {
        const d=gesture.current;
        if (!d || d.id!==e.pointerId) return;
        if (!d.badge) return cancelGesture();
        skipClick.current=performance.now()+350;
        const {target,canvas}=hit(e);
        cancelGesture();
        if (!target && !canvas) return;
        const add=target?[target,file]:[file];
        setSelectedFiles(prev=>[...prev,...add.filter(x=>!prev.some(y=>y.path===x.path))]);
        if (target) setFolders(gs=>linkFolders(gs,file.path,target.path));
      },
      onPointerCancel:cancelGesture,
      onLostPointerCapture:cancelGesture,
      onClickCapture(e) {
        if (performance.now()<skipClick.current) {
          e.preventDefault();
          e.stopPropagation();
          skipClick.current=0;
        }
      }
    };
  }
  function batch(setter,names,value) {
    setter(prev=>({...prev,...Object.fromEntries(names.map(n=>[n,value]))}));
  }
  const [selectedDicom, setSelectedDicom] = React.useState(null);
  const [dicomPreviews, setDicomPreviews] = React.useState({});
  const [dicomSettings, setDicomSettings] = React.useState({
    preset: "teeth",
    viewMode: "only2d",
    quality: 512,
    opacity: 0.82,
    densityMin: 350,
    densityMax: 2200,
    cropMin: 0,
    cropMax: 1,
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: 1
  });
  const [colorsByName, setColorsByName] = React.useState({});
  const [opacByName, setOpacByName] = React.useState(
    {}
  );
  const [visByName, setVisByName] = React.useState(
    {}
  );
  const [wireByName, setWireByName] = React.useState(
    {}
  );
  const [ghostByName, setGhostByName] = React.useState({});
  const [vcByName, setVcByName] = React.useState({});
  const [texAvailableByName, setTexAvailableByName] = React.useState({});
  const [openColorPickerName, setOpenColorPickerName] = React.useState(null);
  const [roughnessByName, setRoughnessByName] = React.useState({});
  const [metalnessByName, setMetalnessByName] = React.useState({});
  React.useEffect(() => {
    if (!isOpen || selectedFiles.length === 0) return;
    setColorsByName((prev) => {
      const next = { ...prev };
      const usedColors = /* @__PURE__ */ new Set();
      let changed = false;
      selectedFiles.forEach((file) => {
        const fileName = getFileName(file);
        const existing = next[fileName];
        if (existing) usedColors.add(existing.toLowerCase());
      });
      selectedFiles.forEach((file) => {
        const fileName = getFileName(file);
        if (next[fileName]) return;
        const preset = getCaseCloudUniqueDefaultMaterial(
          fileName,
          usedColors
        );
        next[fileName] = preset.color;
        usedColors.add(preset.color.toLowerCase());
        changed = true;
      });
      return changed ? next : prev;
    });
    setRoughnessByName((prev) => {
      const next = { ...prev };
      let changed = false;
      selectedFiles.forEach((file) => {
        const fileName = getFileName(file);
        if (next[fileName] != null) return;
        next[fileName] = getCaseCloudDefaultMaterial(fileName).roughness;
        changed = true;
      });
      return changed ? next : prev;
    });
    setMetalnessByName((prev) => {
      const next = { ...prev };
      let changed = false;
      selectedFiles.forEach((file) => {
        const fileName = getFileName(file);
        if (next[fileName] != null) return;
        next[fileName] = getCaseCloudDefaultMaterial(fileName).metalness;
        changed = true;
      });
      return changed ? next : prev;
    });
  }, [isOpen, selectedFiles]);
  const [initialSent, setInitialSent] = React.useState(false), initialViewerState = null, viewerStateSentRef = React.useRef(false), dicomPayload = null, dicomArchives = [];
  const iframeUrl = "/?mode=live&hideSidebar=1&exoLab=1";
  const [input, setInput] = React.useState([]), [parts, setParts] = React.useState([]), [camera, setCamera] = React.useState(null), [revision, setRev] = React.useState(0), [cutout, setCutout] = React.useState(true);
  const [pending, setPending] = React.useState(null), [status, setStatus] = React.useState(""), [shown, setShown] = React.useState(false);
  const task = React.useRef(null), urls = React.useRef([]), snapshot = React.useRef(null);
  function local(blob) {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  }
  React.useEffect(() => () => {
    task.current?.terminate();
    urls.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const source = input.find((f) => f.exo);
  const scans = input.filter((f) => /\.(stl|ply)$/i.test(f.name));
  const valid3DFiles = [...input.map((f) => f.exo ? { ...f, open: () => start(f, input), active: !!camera } : f), ...parts];
  function cancel() {
    task.current?.terminate();
    task.current = null;
    setPending(null);
    setStatus("");
    setShown(false);
  }
  function install(items, cam, options = {}) {
    const chosen = items.filter((f) => f.selected !== false);
    setParts(items);
    setSelectedFiles(chosen);
    setFolders(readFolders(options.folders, chosen));
    setCamera(cam);
    setRev((v) => v + 1);
    setCutout(options.cut !== false);
    const by = (key) => Object.fromEntries(items.filter((f) => f.settings?.[key] !== void 0).map((f) => [f.name, f.settings[key]]));
    setColorsByName(by("c"));
    setVisByName(by("v"));
    setWireByName(by("wf"));
    setOpacByName(by("o"));
    setGhostByName(by("gh"));
    setRoughnessByName(by("r"));
    setMetalnessByName(by("m"));
    setVcByName(Object.fromEntries(items.map((f) => [f.name, f.settings?.vc ?? !!f.vc])));
    setTexAvailableByName(Object.fromEntries(items.map((f) => [f.name, !!f.vc])));
    setInitialSent(false);
    cancel();
  }
  function start(exo, list) {
    cancel();
    const candidates = list.filter((f) => /\.(stl|ply)$/i.test(f.name));
    const w = new Worker(new URL("./exoview-import.worker.js", import.meta.url), {type:"module"});
    task.current = w;
    setStatus("Na\u010D\xEDt\xE1m Exoview\u2026");
    w.onerror = () => {
      cancel();
      setStatus("P\u0159evod se nepoda\u0159il. Zkontrolujte form\xE1t soubor\u016F.");
    };
    w.onmessage = ({ data: d }) => {
      if (task.current !== w) return;
      if (d.error) {
        setStatus(d.error);
        return;
      }
      if (d.progress) {
        setStatus(d.progress);
        return;
      }
      if (d.scene) {
        const names = /* @__PURE__ */ new Set();
        const items = d.scene.parts.map((p, i) => {
          const name = names.has(p.name) ? i + 1 + " \xB7 " + p.name : p.name;
          names.add(name);
          return { name, path: local(p.blob), blob: p.blob, photo: p.photo, vc: p.vc, img: p.photo ? local(p.image) : mini(null, p.mini) };
        });
        install(items, d.scene.camera);
        return;
      }
      const jaws = d.models.flatMap((m, i) => m.jaw ? [i] : []);
      const choices = d.models.map(() => -1);
      const labels = d.models.map((m, i) => m.tooth ? "Zub " + m.tooth : m.jaw ? ["Horn\xED \u010Delist", "Doln\xED \u010Delist"][m.role] || "Sken " + (jaws.indexOf(i) + 1) : "Objekt " + (i + 1));
      const original = [...labels];
      for (let i of jaws) {
        const good = d.fits[i].flatMap((f, j2) => f.ok ? [j2] : []);
        if (good.length !== 1 || jaws.filter((k) => d.fits[k][good[0]].ok).length !== 1) continue;
        const j = good[0];
        choices[i] = j;
        if (d.models[i].role == null) {
          if (/upper|horn[ií]|maxill/i.test(candidates[j].name)) labels[i] = "Horn\xED \u010Delist";
          else if (/lower|doln[ií]|mandib/i.test(candidates[j].name)) labels[i] = "Doln\xED \u010Delist";
        }
      }
      const images = d.minis.map((m) => mini(null, m));
      setInput(list.map((f) => candidates.includes(f) ? { ...f, img: images[candidates.indexOf(f)] } : f));
      const req = { labels, choices, extra: -1, confirmed: false };
      if (!jaws.length || !candidates.length) {
        setStatus("P\u0159ev\xE1d\xEDm vrstvy\u2026");
        w.postMessage(req);
        return;
      }
      setStatus("");
      setShown(true);
      setPending({ ...req, jaws, original, images, previews: d.models.map((m) => m.mini ? mini(null, m.mini) : null), fits: d.fits });
    };
    w.postMessage({ html: exo.blob, scans: candidates.map((c) => c.blob) });
  }
  function addFiles(incoming) {
    const fs = Array.from(incoming);
    if (fs.length === 1 && /\.zip$/i.test(fs[0].name)) {
      restore(fs[0]).catch(() => setStatus("O\u010Dek\xE1v\xE1m ZIP ulo\u017Een\xFD touto testovac\xED verz\xED."));
      return;
    }
    const batch = fs.filter((f) => /\.(obj|stl|ply|html?)$/i.test(f.name));
    if (batch.filter((f) => /\.html?$/i.test(f.name)).length > 1) {
      setStatus("Vyberte jeden export Exoview.");
      return;
    }
    if (!batch.length) return;
    const incomingHTML = batch.some((f) => /\.html?$/i.test(f.name));
    if (incomingHTML && source) {
      setStatus("Pro nov\xFD p\u0159\xEDpad otev\u0159ete nov\xFD test v dal\u0161\xED kart\u011B.");
      return;
    }
    const all = [...input];
    for (const f of batch) if (!all.some((x) => x.name === f.name && x.blob.size === f.size)) all.push({ path: local(f), name: f.name, blob: f, exo: /\.html?$/i.test(f.name) });
    setInput(all);
    if (incomingHTML) start(all.find((f) => f.exo), all);
    else if (source) setStatus("Pro nov\xE9 p\u0159i\u0159azen\xED klikn\u011Bte na dla\u017Edici exocad.");
  }
  onUploadRequested = addFiles;
  function patch(p) {
    setStatus("");
    setPending({ ...pending, confirmed: false, ...p });
  }
  function convert(original) {
    const { labels, choices, extra, confirmed } = pending;
    setStatus("P\u0159ev\xE1d\xEDm vrstvy\u2026");
    task.current.postMessage(original ? { labels: pending.original, choices: choices.map(() => -1), extra: -1, confirmed: false } : { labels, choices, extra, confirmed });
  }
  const needs = pending && (pending.extra >= 0 || pending.choices.filter((x) => x >= 0).length > 1);
  const dialog = shown && pending ? <div className="exo-mask" onKeyDown={(e) => {
    if (e.key === "Escape") cancel();
  }}>
 <div role="dialog" aria-modal="true" aria-label="Přiřazení skenů" className="exo-box">
 <button className="exo-x" onClick={cancel}>×</button><small>exocad &nbsp; / &nbsp; CASE CLOUD</small>
 <h2>Přiřazení skenů</h2><p>Vyberte originály ze zakázky nebo ponechte skeny z Exoview. Návrhy vycházejí z porovnání tvaru.</p>
 {pending.jaws.map((i, k) => <div key={i} className="exo-jaw">
 <select aria-label={"Ozna\u010Den\xED \u010Delisti " + (k + 1)} value={pending.labels[i]} onChange={(e) => patch({ labels: pending.labels.map((v, n) => n === i ? e.target.value : v) })}>
 {["Sken " + (k + 1), "Horn\xED \u010Delist", "Doln\xED \u010Delist"].map((n) => <option key={n}>{n}</option>)}</select>
 <div className="exo-row">{[-1, ...scans.map((_, j) => j)].map((j) => {
    const f = pending.fits[i][j];
    return <button key={j} aria-pressed={pending.choices[i] === j} disabled={j >= 0 && !f.ok} onClick={() => patch({ choices: pending.choices.map((v, n) => n === i ? j : v), extra: -1 })}>
 <img src={j < 0 ? pending.previews[i] : pending.images[j]} /><b>{j < 0 ? "Exoview" : scans[j].name}</b>
 <small>{j < 0 ? "Redukovan\xFD sken" : f.ok ? "Medi\xE1n " + f.median.toFixed(2) + " mm" : "Tvar nesouhlas\xED"}</small></button>;
  })}</div>
 </div>)}
 {pending.jaws.length === 1 && scans.length > 1 && pending.choices[pending.jaws[0]] >= 0 && <div className="exo-jaw">
 <b>{pending.labels.includes("Horn\xED \u010Delist") ? "Doln\xED \u010Delist" : pending.labels.includes("Doln\xED \u010Delist") ? "Horn\xED \u010Delist" : "Druh\xE1 \u010Delist"} · chybí v exportu</b>
 <div className="exo-row"><button aria-pressed={pending.extra < 0} onClick={() => patch({ extra: -1 })}>Nedoplňovat</button>
 {scans.map((s, j) => pending.fits[pending.jaws[0]][j].ok ? null : <button key={j} aria-pressed={pending.extra === j} onClick={() => patch({ extra: j })}><img src={pending.images[j]} /><b>{s.name}</b><small>Ověřit ručně</small></button>)}</div></div>}
 {needs && <label><input type="checkbox" checked={pending.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} /> Oba skeny jsou ze stejného případu a mají společné souřadnice skusu.</label>}
 {status && <p role="status">{status}</p>}
 <div className="exo-actions"><button onClick={() => convert(true)}>Použít původní scénu</button><button disabled={needs && !pending.confirmed} onClick={() => convert(false)}>Použít vybrané skeny</button></div>
 </div></div> : null;
  const tools = <><style>{`
.case-scene-editor *{box-sizing:border-box}.case-scene-editor .scene-file-card[data-cc-path],.cc-leaf [role=button][draggable=false]{user-select:none;touch-action:pan-y}.cc-leaf [role=button][draggable=false]{touch-action:none}.case-scene-editor [data-cc-over]{outline:1px solid #97bcff!important;outline-offset:-2px;background:#6199ff24!important}.case-scene-editor button{font-family:inherit;cursor:pointer}.case-scene-editor button:disabled{cursor:default}.case-scene-editor input{accent-color:#ddd}
.exo-mask{position:fixed;inset:0;display:grid;place-items:center;background:#0009;backdrop-filter:blur(8px);z-index:1000}
.exo-box{background:#101011f5;border:1px solid #ffffff24;border-radius:20px;box-shadow:0 24px 80px #000b;padding:25px;position:relative;width:min(600px,96vw);max-height:92dvh;overflow:auto;color:white;font:13px/1.45 Inter,Arial,sans-serif}
.exo-box h2{margin:8px 0 0;font-size:21px}.exo-box p,.exo-box small{color:#aaa}.exo-box button,.exo-box select,.exo-tools button{border:1px solid #ffffff20;background:#1a1a1c;color:white;border-radius:10px;padding:9px 13px;font-size:12px;font-weight:600;transition:.18s}
.exo-x{position:absolute;right:18px;top:15px}.exo-jaw{border-top:1px solid #fff2;margin-top:16px;padding:14px 0 9px}.exo-row,.exo-actions,.exo-tools{display:flex;gap:8px;align-items:stretch;overflow:auto}.exo-row{margin-top:10px}
.exo-box button:hover,.exo-tools button:hover{border-color:#ffffff69;background:#29292b}.exo-row button{width:142px;flex-shrink:0;display:grid;place-items:center;gap:4px;padding:7px}.exo-row b{width:126px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}.exo-row img{width:100%;height:86px;object-fit:contain}
.exo-row button[aria-pressed=true]{background:#21232a;border-color:#cdd7ee}.exo-box button:disabled{opacity:.42}.exo-actions{margin-top:20px}.exo-actions button{flex:1;padding:13px 8px}.exo-actions button:last-child{background:#426be0}.exo-tools{margin:0 0 12px;flex-wrap:wrap;font-size:12px;color:#bbb}.exo-tools button{padding:6px 9px}.exo-tools span{width:100%}
`}</style>
<div className="exo-tools">{!camera && <span>Test · přidejte Exoview HTML a volitelně PLY nebo STL.</span>}
{camera && <><button onClick={() => setRev((v) => v + 1)}>Původní pohled</button>{parts.some((p) => p.photo) && <button onClick={() => setCutout((v) => !v)}>{cutout ? "Cel\xE1 fotografie" : "V\xFD\u0159ez \xFAst"}</button>}</>}
{status && <span role="status">{status}</span>}</div></>;
  const sendToViewer = React.useCallback(() => {
    if (!liveReady || !iframeRef.current?.contentWindow) return;
    if (editUrl && selectedFiles.length === 0 && !dicomPayload) return;
    const isFirst = !initialSent && selectedFiles.length > 0;
    if (isFirst) setInitialSent(true);
    const viewerStateForInitialSend = !viewerStateSentRef.current ? initialViewerState : null;
    if (viewerStateForInitialSend) viewerStateSentRef.current = true;
    const filesPayload = selectedFiles.map((f, i) => {
      const fName = getFileName(f);
      return {
        photo: !!f.photo,
        n: fName,
        u: f.path,
        photoFile: !!f.photo,
        c: colorsByName[fName] || getCaseCloudDefaultColor(fName),
        o: opacByName[fName] ?? 1,
        v: visByName[fName] ?? true,
        wf: wireByName[fName] ?? false,
        gh: ghostByName[fName] ?? false,
        vc: texAvailableByName[fName] === false ? false : vcByName[fName],
        r: roughnessByName[fName] ?? getCaseCloudDefaultMaterial(fName).roughness,
        m: metalnessByName[fName] ?? getCaseCloudDefaultMaterial(fName).metalness
      };
    });
    try {
      iframeRef.current.contentWindow.postMessage(
        {
          type: "SHADE3D_LIVE",
          payload: {
            files: filesPayload.filter((f) => !f.photoFile),
            exoview: camera ? { revision, camera, photo: photoPayload(filesPayload, cutout) } : null,
            dicom: dicomPayload,
            keepCamera: !!camera || !isFirst,
            viewer_state: viewerStateForInitialSend,
            lights: {
              intensity: 1,
              headlight: { enabled: true, intensity: 2 }
            }
          }
        },
        location.origin
      );
    } catch (e) {
      console.error("Failed to post message to iframe", e);
    }
  }, [
    liveReady,
    camera,
    cutout,
    revision,
    selectedFiles,
    colorsByName,
    opacByName,
    visByName,
    wireByName,
    ghostByName,
    vcByName,
    texAvailableByName,
    roughnessByName,
    metalnessByName,
    initialSent,
    initialViewerState,
    editUrl,
    dicomPayload
  ]);
  React.useEffect(() => {
    if (isOpen && liveReady) {
      sendToViewer();
      const t1 = setTimeout(() => sendToViewer(), 500);
      const t2 = setTimeout(() => sendToViewer(), 1500);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [sendToViewer, isOpen, liveReady]);
  React.useEffect(() => {
    const handler = (e) => {
      const isViewerMessage = e.source === iframeRef.current?.contentWindow && e.origin === location.origin;
      if (!isViewerMessage) return;
      if (isViewerMessage && e.data?.type === "ARTHETIC_ALIGNMENT_MODE") {
        setViewerAlignmentActive(!!e.data?.payload?.active);
      }
      if (isViewerMessage && e.data?.type === "ARTHETIC_TRIM_MODE") {
        setViewerTrimActive(!!e.data?.payload?.active);
      }
      if (isViewerMessage && e.data?.type === "ARTHETIC_MODEL_BUILDER_MODE") {
        setViewerModelBuilderActive(!!e.data?.payload?.active);
      }
      if (isViewerMessage && e.data?.type === "ARTHETIC_REPAIR_MODE") {
        setViewerRepairActive(!!e.data?.payload?.active);
      }
      if (e.data?.type === "SHADE3D_MODEL_TEXTURE_STATE") {
        const payload = e.data?.payload || {};
        const modelName = String(payload.name || "");
        if (modelName) {
          const available = !!payload.hasTextureData;
          setTexAvailableByName((prev) => ({
            ...prev,
            [modelName]: available
          }));
          setVcByName((prev) => {
            if (Object.prototype.hasOwnProperty.call(
              prev,
              modelName
            )) {
              return prev;
            }
            return {
              ...prev,
              [modelName]: available
            };
          });
        }
      }
      if (e.data?.type === "EXO_PHOTO_ERROR") setStatus("Fotografii se nepoda\u0159ilo na\u010D\xEDst.");
      if (e.data?.type === "SHADE3D_SNAPSHOT_RESPONSE") snapshot.current?.(e.data.payload);
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);
  function saveLocal() {
    setBusy(true);
    setStatusText("Ukl\xE1d\xE1m\u2026");
    const timer = setTimeout(() => {
      snapshot.current = null;
      setBusy(false);
      setStatus("Po\u010Dkejte na na\u010Dten\xED sc\xE9ny a zkuste ulo\u017Eit znovu.");
    }, 1e4);
    snapshot.current = async (snap) => {
      snapshot.current = null;
      clearTimeout(timer);
      try {
        const payload = { version: "ARTHETIC-exo-1", camera: snap.camera, cut: cutout, folders: writeFolders(folders,selectedFiles), files: [] }, zip = {};
        for (const [i, f] of selectedFiles.entries()) {
          const n = f.name, key = "model-" + i + (f.photo ? ".photo" : "." + n.split(".").pop());
          zip[key] = new Uint8Array(await f.blob.arrayBuffer());
          if (f.img && !f.photo) zip[i + ".png"] = new Uint8Array(await (await fetch(f.img)).arrayBuffer());
          payload.files.push({ key, name: n, photo: !!f.photo, vc: !!f.vc, settings: { c: colorsByName[n], o: opacByName[n], v: visByName[n], vc: vcByName[n], wf: wireByName[n], gh: ghostByName[n], r: roughnessByName[n], m: metalnessByName[n] } });
        }
        zip["scene.json"] = strToU8(JSON.stringify(payload));
        if (snap.snapshot) zip["preview.jpg"] = new Uint8Array(await (await fetch(snap.snapshot)).arrayBuffer());
        const a = document.createElement("a");
        a.href = local(new Blob([zipSync(zip, { level: 0 })], { type: "application/zip" }));
        a.download = "Arthetic-Exoview.zip";
        a.click();
        setStatus("ZIP lze znovu otev\u0159\xEDt tla\u010D\xEDtkem +. Zak\xE1zka v cloudu se nezm\u011Bnila.");
      } catch {
        setStatus("Kopii se nepoda\u0159ilo ulo\u017Eit.");
      } finally {
        setBusy(false);
      }
    };
    iframeRef.current.contentWindow.postMessage({ type: "SHADE3D_REQUEST_SNAPSHOT" }, location.origin);
  }
  async function restore(file) {
    if (file.size > 25e7) throw Error();
    let bytes = 0;
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (e) => {
      if (!/^(scene\.json|model-\d+\.(ply|obj|stl|photo)|\d+\.png)$/i.test(e.name)) return false;
      bytes += e.originalSize;
      if (bytes > 3e8 || e.compression !== 0) throw Error();
      return true;
    } });
    if (zip["scene.json"].length > 2e5) throw Error();
    const m = JSON.parse(strFromU8(zip["scene.json"]));
    if (m.version !== "ARTHETIC-exo-1" || !Array.isArray(m.files) || m.files.length > 80 || !m.camera?.matrix?.every(Number.isFinite)) throw Error();
    const items = m.files.map((f, i) => {
      const raw = zip[f.key];
      if (!raw || typeof f.name !== "string" || !/^model-\d+\.(ply|obj|stl|photo)$/i.test(f.key) || !/^.+\.(jpg|ply|obj|stl)$/i.test(f.name)) throw Error();
      const blob = new Blob([raw]), img = f.photo ? local(new Blob([raw.slice(4 + new DataView(raw.buffer, raw.byteOffset).getUint32(0, true))], { type: "image/jpeg" })) : zip[i + ".png"] ? local(new Blob([zip[i + ".png"]], { type: "image/png" })) : null;
      return { name: f.name, path: local(blob), photo: !!f.photo, vc: !!f.vc, settings: f.settings, blob, img };
    });
    setInput([]);
    install(items, m.camera, m);
  }
  const emptySceneHint = useSceneEmptyHintLifecycle({
    active: isOpen && !editUrl && selectedFiles.length === 0 && !selectedDicom,
    iframeUrl,
    iframeRef
  });
  React.useEffect(() => {
    if (!isOpen) return;
    const body = document.body, root = document.documentElement;
    const previousBody = body.style.overflow, previousRoot = root.style.overflow;
    body.style.overflow = root.style.overflow = "hidden";
    return () => {
      body.style.overflow = previousBody;
      root.style.overflow = previousRoot;
    };
  }, [isOpen]);
  if (!isOpen || typeof document === "undefined") return null;
  return createPortal(
    <div
      className="case-scene-editor"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = sceneDragRef.current && !event.target.closest(".scene-editor-panel") ? "copy" : "none";
      }}
      onDrop={(event) => {
        if (sceneDragRef.current && !event.target.closest(".scene-editor-panel"))
          dropIntoScene(event);
        else event.preventDefault();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999999,
        fontFamily: "Inter, sans-serif",
        color: "white"
      }}
    >
            <style>{sceneEditorStyles}</style>
{dialog}
            <style>{`
                .scene-empty-selection-hint { animation:sceneEmptySelectionHintIn 280ms cubic-bezier(.22,.8,.3,1) both; }
                @keyframes sceneEmptySelectionHintIn { from {opacity:0;transform:translateY(5px)} to {opacity:1;transform:translateY(0)} }
                @media(prefers-reduced-motion:reduce) { .scene-empty-selection-hint {animation:none} }
            `}</style>
            <div
      style={{
        position: "absolute",
        inset: 0,
        background: "#111",
        overflow: "hidden"
      }}
    >
                <iframe
      ref={iframeRef}
      src={iframeUrl}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        border: "none"
      }}
      onLoad={() => {
        emptySceneHint.onLoad();
        setLiveReady(true);
        iframeRef.current?.contentWindow?.postMessage(
          {
            type: "ARTHETIC_EDITOR_CAPABILITIES",
            payload: {
              canSaveAlignedToCase: false,
              canSaveTrimmedToCase: false,
              canSaveRepairedToCase: false
            }
          },
          "*"
        );
      }}
    />
                {emptySceneHint.ready && <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 2
      }}
    >
                        <div
      className="scene-empty-selection-hint"
      role="status"
      style={{
        padding: "13px 18px",
        borderRadius: 12,
        background: "rgba(8,8,9,.78)",
        border: "1px solid rgba(255,255,255,.10)",
        boxShadow: "0 16px 50px rgba(0,0,0,.35)",
        backdropFilter: "blur(14px)",
        color: "#a1a1aa",
        fontSize: 13,
        fontWeight: 500,
        letterSpacing: ".01em"
      }}
    >
                            Vyberte vlevo modely, které chcete načíst do scény
                        </div>
                    </div>}
            </div>

            {draggedSceneFile && <div
      className="scene-canvas-drop"
      aria-label="Přidat soubor do scény"
      onDragEnter={(event) => {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={dropIntoScene}
    >
                    <span>Pusťte pro přidání do scény</span>
                </div>}

            <div
      className={`scene-editor-panel${scenePanelCollapsed ? " is-collapsed" : ""}`}
      style={{
        position: "absolute",
        left: 10,
        top: 10,
        bottom: scenePanelCollapsed ? void 0 : 10,
        height: scenePanelCollapsed ? 50 : "calc(100dvh - 20px)",
        maxHeight: "calc(100dvh - 20px)",
        overflow: "hidden",
        borderRadius: 14,
        width: scenePanelCollapsed ? 58 : "min(380px, calc(100vw - 20px))",
        transform: viewerWorkspaceActive ? "translate3d(calc(-100% - 24px),0,0)" : "translate3d(0,0,0)",
        opacity: viewerWorkspaceActive ? 0 : 1,
        pointerEvents: viewerWorkspaceActive ? "none" : "auto",
        background: "rgba(12,12,12,.88)",
        backdropFilter: "blur(24px) saturate(130%)",
        WebkitBackdropFilter: "blur(24px) saturate(130%)",
        border: "1px solid rgba(255,255,255,.10)",
        boxShadow: "12px 0 40px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.025)",
        display: "flex",
        flexDirection: "column",
        zIndex: 10,
        transition: "width .28s cubic-bezier(.2,.75,.25,1), height .28s cubic-bezier(.2,.75,.25,1), transform .48s cubic-bezier(.2,.8,.2,1), opacity .30s ease, border-color .2s ease, box-shadow .2s ease",
        willChange: "transform, opacity"
      }}
    >
                <header className="scene-editor-header">
                    <button
      type="button"
      className="case-cloud-brand-back scene-header-brand"
      aria-label="Zpět na zakázku"
      aria-hidden={scenePanelCollapsed}
      tabIndex={scenePanelCollapsed ? -1 : 0}
      disabled={busy || scenePanelCollapsed}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
      style={{
        ...caseCloudShellStyles.brandButton,
        position: "absolute",
        left: 12,
        top: 12
      }}
    >
                        <span style={caseCloudShellStyles.brandTextWrap}>
                            <span style={caseCloudShellStyles.brandMain}>
                                <span style={caseCloudShellStyles.brandArt}>
                                    ART
                                </span>
                                <span style={caseCloudShellStyles.brandHetic}>
                                    HETIC
                                </span>
                            </span>
                            <span style={caseCloudShellStyles.brandSub}>
                                CASE CLOUD
                            </span>
                        </span>
                        <span
      className="case-cloud-brand-arrow"
      style={caseCloudShellStyles.brandArrow}
      aria-hidden="true"
    >
                            <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
                                <path d="M19 12H5m7 7-7-7 7-7" />
                            </svg>
                        </span>
                    </button>
                    <h2
      className="scene-editor-title"
      aria-hidden={scenePanelCollapsed}
    >
                        {editUrl ? "Upravit 3D sc\xE9nu" : "Vytvo\u0159it 3D sc\xE9nu"}
                    </h2>
                    <button
      type="button"
      className="scene-panel-toggle"
      aria-label={scenePanelCollapsed ? "Rozbalit panel sc\xE9ny" : "Sbalit panel sc\xE9ny"}
      aria-expanded={!scenePanelCollapsed}
      aria-controls={scenePanelId}
      onClick={() => setScenePanelCollapsed((value) => !value)}
    >
                        <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
                            <rect x="3" y="4" width="18" height="16" rx="3" />
                            <path d="M15 4v16" />
                            <path
      d={scenePanelCollapsed ? "m8 9 3 3-3 3" : "m11 9-3 3 3 3"}
    />
                        </svg>
                    </button>
                </header>

                <div
      className="scene-editor-scroll"
      id={scenePanelId}
      aria-hidden={scenePanelCollapsed}
      ref={(node) => {
        if (node) {
          if (scenePanelCollapsed)
            node.setAttribute("inert", "");
          else node.removeAttribute("inert");
        }
      }}
      style={{
        flex: 1,
        minHeight: 0,
        overflow: "hidden",
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 24
      }}
    >
                    <div
      className="scene-section-scroll"
      style={{
        flex: "1 1 0",
        minHeight: 0,
        overflowY: "auto",
        overflowX: "hidden"
      }}
    >
{tools}
                        <SceneFilePicker
      onSceneDragStart={(attachment, kind) => {
        sceneDragRef.current = { attachment, kind };
        setDraggedSceneFile({ attachment, kind });
      }}
      onSceneDragEnd={finishSceneDrag}
      dropProps={dropProps}
      grab={grab}
      folderName={f=>activeFolders.find(g=>g.paths.includes(f.path))?.name}
      files={valid3DFiles}
      archives={dicomArchives}
      selected={selectedFiles}
      dicom={selectedDicom}
      dicomPreviews={dicomPreviews}
      onSelect={setSelectedFiles}
      onDicom={(att) => {
        setSelectedDicom(att);
        if (att)
          setDicomSettings((previous) => ({
            ...previous,
            viewMode: "only2d",
            visible: true
          }));
      }}
      onUpload={onUploadRequested}
      supabase={supabase}
      caseId={labCaseId}
      queue={uiQueue}
      uploadIds={attachmentUploadIds}
      uploadOrder={uploadCardOrder}
      getName={getFileName}
    />
                    </div>

                    {(selectedFiles.length > 0 || selectedDicom) && <div
      className="scene-section-scroll"
      style={{
        flex: "0 1 auto",
        minHeight: 0,
        maxHeight: "calc(50% - 12px)",
        overflowY: "auto",
        overflowX: "hidden"
      }}
    >
                            <div
      style={{
        fontSize: 12,
        color: "#aaa",
        marginBottom: 12,
        fontWeight: 600
      }}
    >
                                VZHLED SOUBORŮ {selectedFiles.length>1 && <span style={{fontWeight:400,fontSize:10,float:"right"}}>Přetažením na sebe vytvoříte složku</span>}
                            </div>
                            <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12
      }}
    >
                                {selectedDicom && <div
      style={{
        padding: "9px 10px",
        borderRadius: ctCardExpanded ? 14 : 11,
        border: "1px solid rgba(255,255,255,.10)",
        background: ctCardExpanded ? "rgba(12,12,12,.96)" : "rgba(255,255,255,.025)",
        boxShadow: ctCardExpanded ? "0 18px 46px rgba(0,0,0,.30)" : "none",
        transition: "border-radius .32s ease, background .28s ease, border-color .28s ease, box-shadow .32s ease"
      }}
    >
                                        <div
      role="button"
      tabIndex={0}
      aria-label="Nastavení materiálu CT"
      aria-expanded={ctCardExpanded}
      onClick={() => setCtCardExpanded(
        (value) => !value
      )}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setCtCardExpanded(
            (value) => !value
          );
        }
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        cursor: "pointer",
        marginBottom: 9
      }}
    >
                                            <span
      title={getFileName(
        selectedDicom
      )}
      style={{
        flex: 1,
        minWidth: 0,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        fontSize: 11,
        fontWeight: 700
      }}
    >
                                                {getFileName(selectedDicom)}
                                            </span>
                                            <span
      style={{
        width: 24,
        height: 24,
        display: "grid",
        placeItems: "center",
        border: "1px solid rgba(255,255,255,.075)",
        borderRadius: 7,
        color: ctCardExpanded ? "#ededed" : "#858585"
      }}
    >
                                                <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      style={{
        transform: ctCardExpanded ? "rotate(180deg)" : "rotate(0)",
        transition: "transform .22s cubic-bezier(.2,.75,.25,1)"
      }}
    >
                                                    <path
      d="M6 9l6 6 6-6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
                                                </svg>
                                            </span>
                                        </div>
                                        <div
      style={{
        display: "grid",
        gridTemplateColumns: "32px minmax(0,1fr) 32px",
        alignItems: "center",
        gap: 7
      }}
    >
                                            <button
      type="button"
      aria-label="Barva CT"
      onClick={() => setCtCardExpanded(
        (value) => !value
      )}
      style={{
        width: 29,
        height: 22,
        borderRadius: 6,
        background: "#252525",
        border: "1px solid #555",
        padding: 3,
        cursor: "pointer",
        transition: "border-color .2s, background .2s"
      }}
    >
                                                <span
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        borderRadius: 3,
        background: dicomSettings.color || "#A29C90"
      }}
    />
                                            </button>
                                            <input
      aria-label="Krytí CT"
      type="range"
      min={0.05}
      max={1}
      step={0.01}
      value={dicomSettings.opacity}
      onChange={(event) => setDicomSettings(
        (previous) => ({
          ...previous,
          opacity: Number(
            event.target.value
          )
        })
      )}
      style={{
        width: "100%",
        accentColor: "#bbb",
        cursor: "pointer"
      }}
    />
                                            <button
      type="button"
      aria-label={dicomSettings.visible === false ? "Zobrazit CT" : "Skr\xFDt CT"}
      aria-pressed={dicomSettings.visible !== false}
      onClick={() => setDicomSettings(
        (previous) => ({
          ...previous,
          visible: previous.visible === false
        })
      )}
      style={{
        width: 30,
        height: 24,
        display: "grid",
        placeItems: "center",
        border: "1px solid rgba(255,255,255,.1)",
        borderRadius: 7,
        background: "rgba(255,255,255,.025)",
        color: dicomSettings.visible === false ? "#666" : "#ccc",
        cursor: "pointer",
        transition: "color .2s ease, background .2s ease, border-color .2s ease"
      }}
    >
                                                <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
                                                    {dicomSettings.visible !== false ? <>
                                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z" />
                                                            <circle
      cx="12"
      cy="12"
      r="3"
    />
                                                        </> : <>
                                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                                            <path d="m1 1 22 22" />
                                                        </>}
                                                </svg>
                                            </button>
                                        </div>
                                        <button
      type="button"
      onClick={() => iframeRef.current?.contentWindow?.postMessage(
        {
          type: "SHADE3D_DICOM_CONVERT"
        },
        "*"
      )}
      style={{
        width: "100%",
        marginTop: 10,
        minHeight: 30,
        border: "1px solid rgba(255,255,255,.1)",
        borderRadius: 7,
        background: "rgba(255,255,255,.025)",
        color: "#ccc",
        font: "inherit",
        fontSize: 10,
        cursor: "pointer",
        transition: "background .2s ease, border-color .2s ease"
      }}
    >
                                            Konvertovat do 3D
                                        </button>
                                        <div
      aria-hidden={!ctCardExpanded}
      ref={(node) => {
        if (node) {
          if (ctCardExpanded)
            node.removeAttribute(
              "inert"
            );
          else
            node.setAttribute(
              "inert",
              ""
            );
        }
      }}
      style={{
        display: "grid",
        gridTemplateRows: ctCardExpanded ? "1fr" : "0fr",
        opacity: ctCardExpanded ? 1 : 0,
        transform: ctCardExpanded ? "translateY(0) scale(1)" : "translateY(-7px) scale(.988)",
        filter: ctCardExpanded ? "blur(0)" : "blur(2.5px)",
        pointerEvents: ctCardExpanded ? "auto" : "none",
        overflow: "hidden",
        transition: "grid-template-rows .40s cubic-bezier(.2,.75,.25,1), opacity .22s .06s ease, transform .36s cubic-bezier(.2,.75,.25,1), filter .25s ease"
      }}
    >
                                            <div
      style={{
        minHeight: 0,
        overflow: "hidden"
      }}
    >
                                                <ArtheticSceneColorPicker
      value={dicomSettings.color || "#A29C90"}
      onChange={(color) => setDicomSettings(
        (previous) => ({
          ...previous,
          color
        })
      )}
    />
                                                <div
      style={{
        marginTop: 10,
        paddingTop: 10,
        borderTop: "1px solid rgba(255,255,255,.07)",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 12
      }}
    >
                                                    {[
      [
        "Roughness",
        "roughness",
        0.42
      ],
      [
        "Metalness",
        "metalness",
        0.52
      ]
    ].map(
      ([
        label,
        key,
        fallback
      ]) => <label
        key={String(
          key
        )}
        style={{
          fontSize: 10,
          color: "#aaa"
        }}
      >
                                                                <span
        style={{
          display: "flex",
          justifyContent: "space-between"
        }}
      >
                                                                    <span>
                                                                        {label}
                                                                    </span>
                                                                    <b>
                                                                        {Math.round(
        (dicomSettings[String(
          key
        )] ?? Number(
          fallback
        )) * 100
      )}{" "}
                                                                        %
                                                                    </b>
                                                                </span>
                                                                <input
        aria-label={String(
          label
        ) + " CT"}
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={dicomSettings[String(
          key
        )] ?? Number(
          fallback
        )}
        onChange={(event) => setDicomSettings(
          (previous) => ({
            ...previous,
            [String(
              key
            )]: Number(
              event.target.value
            )
          })
        )}
        style={{
          width: "100%",
          accentColor: "#bbb"
        }}
      />
                                                            </label>
    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>}
                                <SceneFolderList files={selectedFiles} folders={activeFolders} update={setFolders}
      dropProps={dropProps} colors={colorsByName} visible={visByName}
      show={(names,v)=>batch(setVisByName,names,v)}
      paint={(names,v)=>{batch(setColorsByName,names,v);batch(setVcByName,names,false)}}>
      {(f, idx, inside) => {
      const fName = getFileName(f);
      const uniqueKey = f.path || `sel-${idx}`;
      const isVisible = visByName[fName] ?? true;
      const isWire = wireByName[fName] ?? false;
      const isGhost = ghostByName[fName] ?? false;
      const isTexKnown = Object.prototype.hasOwnProperty.call(
        texAvailableByName,
        fName
      );
      const isTexAvailable = isTexKnown && texAvailableByName[fName] === true;
      const isTex = isTexAvailable && (vcByName[fName] ?? false);
      const isColorOpen = openColorPickerName === fName;
      const toggleMaterialOpen = () => setOpenColorPickerName(
        (previous) => previous === fName ? null : fName
      );
      return <div
        key={uniqueKey}
        style={{
          background: isColorOpen ? "rgba(12,12,12,.96)" : "rgba(255,255,255,.025)",
          padding: "9px 10px",
          borderRadius: isColorOpen ? 14 : 11,
          border: isColorOpen ? "1px solid rgba(255,255,255,.10)" : "1px solid rgba(255,255,255,.065)",
          boxShadow: isColorOpen ? "0 18px 46px rgba(0,0,0,.30)" : "none",
          transition: "border-radius .32s ease, background .28s ease, border-color .28s ease, box-shadow .32s ease"
        }}
      >
                                            <div
        role="button"
        tabIndex={0}
      {...grab(f)}
      onClick={toggleMaterialOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggleMaterialOpen();
          }
        }}
        aria-expanded={isColorOpen}
        title="Přetáhnout na soubor nebo složku · Kliknutím upravit vzhled"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          minWidth: 0,
          marginBottom: 7,
          padding: "3px 2px",
          borderRadius: 8,
          cursor: "grab", paddingRight: inside ? 30 : 2
        }}
      ><span className="cc-grip" aria-hidden="true">⠿</span>
                                                <div
        style={{
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          color: "#d7d7d7",
          fontSize: 10.5,
          fontWeight: 680
        }}
        title={fName}
      >
                                                    {fName}
                                                </div>
                                                <span
        aria-hidden="true"
        style={{
          width: 24,
          height: 24,
          flex: "0 0 24px",
          display: "grid",
          placeItems: "center",
          borderRadius: 7,
          border: isColorOpen ? "1px solid rgba(255,255,255,.18)" : "1px solid rgba(255,255,255,.075)",
          background: isColorOpen ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.02)",
          color: isColorOpen ? "#ededed" : "#858585"
        }}
      >
                                                    <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        style={{
          transform: isColorOpen ? "rotate(180deg)" : "rotate(0deg)",
          transition: "transform .22s cubic-bezier(.2,.75,.25,1)"
        }}
      >
                                                        <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
                                                    </svg>
                                                </span>
                                            </div>
                                            <div
        style={{
          display: "grid",
          gridTemplateColumns: "32px minmax(0,1fr) 32px 32px 32px 32px",
          alignItems: "center",
          columnGap: 7,
          rowGap: 8
        }}
      >
                                                <button
        type="button"
        onClick={toggleMaterialOpen}
        aria-expanded={isColorOpen}
        title="Barva a materiál modelu"
        style={{
          width: 32,
          height: 24,
          border: isColorOpen ? "1px solid rgba(255,255,255,.24)" : "1px solid rgba(255,255,255,.12)",
          borderRadius: 7,
          padding: 3,
          cursor: "pointer",
          background: "rgba(255,255,255,.025)",
          boxSizing: "border-box",
          display: "grid",
          placeItems: "stretch"
        }}
      >
                                                    <span
        style={{
          width: "100%",
          height: "100%",
          borderRadius: 4,
          background: colorsByName[fName] || getCaseCloudDefaultColor(
            fName
          ),
          border: "1px solid rgba(255,255,255,.14)",
          boxShadow: "inset 0 0 0 1px rgba(0,0,0,.12)"
        }}
      />
                                                </button>
                                                <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={opacByName[fName] ?? 1}
        onChange={(e) => setOpacByName((p) => ({
          ...p,
          [fName]: parseFloat(
            e.target.value
          )
        }))}
        style={{
          flex: 1,
          minWidth: 0,
          accentColor: "#bdbdbd"
        }}
      />

                                                <button
        type="button"
        disabled={!isTexAvailable}
        onClick={() => {
          if (!isTexAvailable)
            return;
          setVcByName((p) => ({
            ...p,
            [fName]: !(p[fName] ?? false)
          }));
        }}
        style={{
          width: 32,
          height: 24,
          background: isTex ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.025)",
          color: isTex ? "#f1f1f1" : "#bdbdbd",
          border: isTex ? "1px solid rgba(255,255,255,.25)" : "1px solid rgba(255,255,255,.09)",
          borderRadius: 7,
          padding: 0,
          fontSize: 8.5,
          fontWeight: 720,
          cursor: isTexAvailable ? "pointer" : "default",
          opacity: isTexKnown ? isTexAvailable ? 1 : 0.35 : 0.5
        }}
        title={!isTexKnown ? "Zji\u0161\u0165uji barevn\xE1 data modelu\u2026" : isTexAvailable ? "Zapnout/vypnout texturu" : "Model neobsahuje texturu ani vertex colors"}
      >
                                                    TEX
                                                </button>

                                                <button
        type="button"
        onClick={() => {
          const next = !isWire;
          setWireByName((p) => ({
            ...p,
            [fName]: next
          }));
          if (next)
            setGhostByName(
              (p) => ({
                ...p,
                [fName]: false
              })
            );
        }}
        style={{
          width: 32,
          height: 24,
          background: isWire ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.025)",
          color: isWire ? "#f1f1f1" : "#bdbdbd",
          border: isWire ? "1px solid rgba(255,255,255,.25)" : "1px solid rgba(255,255,255,.09)",
          borderRadius: 7,
          padding: 0,
          fontSize: 8.5,
          fontWeight: 720,
          cursor: "pointer"
        }}
        title="Přepnout drátěný model (Wireframe)"
      >
                                                    WF
                                                </button>

                                                <button
        type="button"
        onClick={() => {
          const next = !isGhost;
          setGhostByName((p) => ({
            ...p,
            [fName]: next
          }));
          if (next)
            setWireByName(
              (p) => ({
                ...p,
                [fName]: false
              })
            );
        }}
        aria-pressed={isGhost}
        style={{
          width: 32,
          height: 24,
          background: isGhost ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.025)",
          color: isGhost ? "#f1f1f1" : "#bdbdbd",
          border: isGhost ? "1px solid rgba(255,255,255,.25)" : "1px solid rgba(255,255,255,.09)",
          borderRadius: 7,
          padding: 0,
          fontSize: 8.2,
          fontWeight: 760,
          cursor: "pointer"
        }}
        title={isGhost ? "Vypnout Ghost zobrazen\xED" : "Ghost \u2013 transparentn\xED diagnostick\xE1 sko\u0159epina"}
      >
                                                    GH
                                                </button>

                                                <button
        onClick={() => setVisByName((p) => ({
          ...p,
          [fName]: !isVisible
        }))}
        style={{
          width: 32,
          height: 24,
          background: isVisible ? "rgba(255,255,255,.025)" : "rgba(255,255,255,.012)",
          border: "1px solid rgba(255,255,255,.09)",
          color: "white",
          borderRadius: 7,
          padding: 0,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
        title={isVisible ? "Skr\xFDt" : "Zobrazit"}
      >
                                                    {isVisible ? <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
      >
                                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                                            <circle
        cx="12"
        cy="12"
        r="3"
      />
                                                        </svg> : <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
      >
                                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                                            <line
        x1="1"
        y1="1"
        x2="23"
        y2="23"
      />
                                                        </svg>}
                                                </button>
                                            </div>

                                            <div
        style={{
          display: "grid",
          gridTemplateRows: isColorOpen ? "1fr" : "0fr",
          opacity: isColorOpen ? 1 : 0,
          transform: isColorOpen ? "translateY(0) scale(1)" : "translateY(-7px) scale(.988)",
          filter: isColorOpen ? "blur(0)" : "blur(2.5px)",
          pointerEvents: isColorOpen ? "auto" : "none",
          overflow: "hidden",
          transition: "grid-template-rows .40s cubic-bezier(.2,.75,.25,1), opacity .22s .06s ease, transform .36s cubic-bezier(.2,.75,.25,1), filter .25s ease"
        }}
      >
                                                <div
        style={{
          minHeight: 0,
          overflow: "hidden"
        }}
      >
                                                    <ArtheticSceneColorPicker
        value={colorsByName[fName] || getCaseCloudDefaultColor(
          fName
        )}
        onChange={(nextColor) => setColorsByName(
          (previous) => ({
            ...previous,
            [fName]: nextColor
          })
        )}
      />

                                                    <div
        style={{
          marginTop: 2,
          paddingTop: 10,
          borderTop: "1px solid rgba(255,255,255,.07)",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12
        }}
      >
                                                        <label
        style={{
          minWidth: 0
        }}
      >
                                                            <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 5,
          color: "#777",
          fontSize: 8.7,
          fontWeight: 680
        }}
      >
                                                                <span>
                                                                    Roughness
                                                                </span>
                                                                <span
        style={{
          color: "#d7d7d7",
          fontVariantNumeric: "tabular-nums"
        }}
      >
                                                                    {Math.round(
        (roughnessByName[fName] ?? getCaseCloudDefaultMaterial(
          fName
        ).roughness) * 100
      )}
                                                                    %
                                                                </span>
                                                            </div>
                                                            <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={roughnessByName[fName] ?? getCaseCloudDefaultMaterial(
          fName
        ).roughness}
        onChange={(event) => {
          setRoughnessByName(
            (previous) => ({
              ...previous,
              [fName]: parseFloat(
                event.target.value
              )
            })
          );
        }}
        style={{
          width: "100%",
          accentColor: "#a3a3a3"
        }}
      />
                                                        </label>

                                                        <label
        style={{
          minWidth: 0
        }}
      >
                                                            <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 5,
          color: "#777",
          fontSize: 8.7,
          fontWeight: 680
        }}
      >
                                                                <span>
                                                                    Metalness
                                                                </span>
                                                                <span
        style={{
          color: "#d7d7d7",
          fontVariantNumeric: "tabular-nums"
        }}
      >
                                                                    {Math.round(
        (metalnessByName[fName] ?? getCaseCloudDefaultMaterial(
          fName
        ).metalness) * 100
      )}
                                                                    %
                                                                </span>
                                                            </div>
                                                            <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={metalnessByName[fName] ?? getCaseCloudDefaultMaterial(
          fName
        ).metalness}
        onChange={(event) => {
          setMetalnessByName(
            (previous) => ({
              ...previous,
              [fName]: parseFloat(
                event.target.value
              )
            })
          );
        }}
        style={{
          width: "100%",
          accentColor: "#a3a3a3"
        }}
      />
                                                        </label>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>;
      }}
      </SceneFolderList>
                            </div>
                        </div>}
                </div>

                <div
      className="scene-editor-footer"
      aria-hidden={scenePanelCollapsed}
      ref={(node) => {
        if (node) {
          if (scenePanelCollapsed)
            node.setAttribute("inert", "");
          else node.removeAttribute("inert");
        }
      }}
      style={{
        padding: 20,
        flexShrink: 0,
        background: "transparent"
      }}
    >
                    <button
      className="scene-save-button"
      onClick={(e) => {
        e.stopPropagation();
        saveLocal();
      }}
      disabled={busy || selectedFiles.length === 0 && !selectedDicom}
      style={{
        width: "100%",
        background: busy || selectedFiles.length === 0 && !selectedDicom ? "rgba(255,255,255,.05)" : "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)",
        color: busy || selectedFiles.length === 0 && !selectedDicom ? "#9ca3af" : "white",
        border: busy || selectedFiles.length === 0 && !selectedDicom ? "1px solid #3f3f46" : "none",
        borderRadius: 12,
        padding: "12px 26px",
        fontSize: 16,
        fontWeight: 600,
        minHeight: 46,
        cursor: busy || selectedFiles.length === 0 && !selectedDicom ? "not-allowed" : "pointer",
        opacity: busy ? 0.7 : 1
      }}
    >
                        {busy ? statusText : "Ulo\u017Eit kopii \xB7 ZIP"}
                    </button>
                </div>
            </div>

        </div>,
    document.body
  );
}
