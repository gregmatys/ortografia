// Wersja WWW nie ładuje SDK natywnego i zachowuje obecne zachowanie.
export const platform = {
  native: false,
  feedback() {},
  speak: null,
  stopSpeech() {},
};
export function configurePlatform(implementation) { Object.assign(platform, implementation); }

export function roundId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // WebKit iOS 15.0–15.3: identyfikator tylko lokalnej rundy, bez ID urządzenia.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

export function isFocusVisible(element) {
  try { return element.matches(":focus-visible"); }
  catch { return element === document.activeElement; }
}

export function animateFrames(element, frames, options) {
  if (platform.native && !CSS.supports("translate", "0 0") && Array.isArray(frames)) {
    frames = frames.map(({ translate, rotate, scale, ...frame }) => {
      const transforms = [];
      if (translate && translate !== "none") transforms.push(`translate(${translate.trim().replace(/\s+/, ", ")})`);
      if (rotate && rotate !== "none") transforms.push(`rotate(${rotate})`);
      if (scale !== undefined && scale !== "none") transforms.push(`scale(${scale})`);
      if (frame.transform && frame.transform !== "none") transforms.push(frame.transform);
      return { ...frame, transform: transforms.join(" ") || "none" };
    });
  }
  return element.animate(frames, options);
}
