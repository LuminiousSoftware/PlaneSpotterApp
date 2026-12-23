// Treat OCR as a list of suggestions. Never repair guessed digits or letters.
export function readTails(lines: string[]) {
  const found = new Set<string>();
  const patterns = /^(?:N[1-9]\d{0,4}[A-HJ-NP-Z]{0,2}|(?:G|D|F|I|C|B)-[A-Z0-9]{4}|(?:OO|OH|OY|SE|EI|EC|HB|PH|OE|OK|SP|CS|TC|VH|ZK|LX|LN|TF|9H|9V|A6|VT|ES|HA|LY|YL|YR|LZ|SX|OM|ZS|PR|PT|PP|XA|CC|LV|PK|HS|SU|HZ|A7)-[A-Z0-9]{3}|JA[A-Z0-9]{4}|HL\d{4})$/;
  for (const line of lines) {
    const clean = line.toUpperCase().replace(/\s*[-‐‑–—]\s*/g,"-");
    for (const token of clean.split(/[^A-Z0-9-]+/)) {
      if (token.startsWith("N") && token.length>6) continue;
      if (patterns.test(token)) found.add(token);
    }
  }
  return [...found].slice(0,4);
}

type Reader = {postMessage:(encoded:string)=>Promise<string[]>};
export function tailReader() {
  return location.protocol==="file:" ?
    (window as Window & {webkit?:{messageHandlers?:{airTail?:Reader}}}).webkit?.messageHandlers?.airTail : undefined;
}

export async function scanPhoto(url:string,reader:Reader) {
  const img = new Image();
  img.src=url;
  await img.decode();
  const scale=Math.min(1,2700/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(img.naturalWidth*scale);
  canvas.height=Math.round(img.naturalHeight*scale);
  try {
    canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
    return readTails(await reader.postMessage(canvas.toDataURL("image/jpeg",.91).split(",")[1]));
  } finally { canvas.width=canvas.height=0; }
}
