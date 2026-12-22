type Share = { postMessage: (data: { kind: string; base64: string }) => Promise<boolean> };
const bridge = (window as Window & { webkit?: { messageHandlers?: { airShare?: Share } } })
  .webkit?.messageHandlers?.airShare;
export const native = location.protocol === "airapp:" && Boolean(bridge);

export function cardLink(id: string) {
  return native ? "airdex://catch/" + id : location.origin + location.pathname + "#catch/" + id;
}

export async function saveFile(blob: Blob, name: string) {
  if (native && bridge) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(new Error("Cannot read export"));
      reader.readAsDataURL(blob);
    });
    const saved = await bridge.postMessage({
      kind: blob.type === "application/pdf" ? "pdf" : "png",
      base64,
    });
    return saved ? "Shared · " + name : "Sharing cancelled";
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return "Download ready · " + name;
}

// WebKit may withhold randomUUID from custom schemes.
export function exportID() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, "0")).join("");
}
