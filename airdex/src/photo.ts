// Keep the original JPEG camera evidence when resizing. Canvas has already
// applied the orientation, so the copy must not be rotated a second time.
export function cameraSegment(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 255 || bytes[1] !== 216) return;
  for (let i = 2; i + 4 <= bytes.length && bytes[i] === 255;) {
    const tag = bytes[i + 1],
      length = view.getUint16(i + 2),
      end = i + 2 + length;
    if (tag === 218 || tag === 217 || length < 2 || end > bytes.length) break;
    if (
      tag === 225 &&
      length >= 16 &&
      view.getUint32(i + 4) === 0x45786966 &&
      view.getUint16(i + 8) === 0
    ) {
      const segment = bytes.slice(i, end);
      const data = new DataView(segment.buffer);
      const le = data.getUint16(10) === 0x4949;
      if (data.getUint16(12, le) !== 42) return;
      const dir = 10 + data.getUint32(14, le);
      if (dir < 18 || dir + 2 > segment.length) return;
      const count = data.getUint16(dir, le);
      if (dir + 2 + 12 * count > segment.length) return;
      for (let j = dir + 2; j < dir + 2 + 12 * count; j += 12) {
        if (
          data.getUint16(j, le) === 274 &&
          data.getUint16(j + 2, le) === 3 &&
          data.getUint32(j + 4, le) === 1
        )
          data.setUint16(j + 8, 1, le);
      }
      return segment;
    }
    i = end;
  }
}

export async function preparePhoto(file: File) {
  const url = URL.createObjectURL(file),
    img = new Image();
  const canvas = document.createElement("canvas");
  try {
    img.src = url;
    await img.decode().catch(() => {
      throw Error(
        "Can’t open this photo. Try exporting it as a JPEG from Photos.",
      );
    });
    const w = img.naturalWidth,
      h = img.naturalHeight;
    if (Math.min(w, h) < 100)
      throw Error("Choose a photo at least 100 pixels on each side.");
    if (
      file.size <= 8388608 &&
      w * h <= 4000000 &&
      (file.type === "image/jpeg" || file.type === "image/png")
    )
      return file;
    const scale = Math.min(
      1,
      2200 / Math.max(w, h),
      Math.sqrt(3600000 / (w * h)),
    );
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    if (Math.min(canvas.width, canvas.height) < 100)
      throw Error("Crop this panorama to the aircraft first.");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Not enough memory. Try a smaller photo.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Try a smaller photo."))),
        "image/jpeg",
        0.91,
      ),
    );
    const segments: BlobPart[] = [jpeg.slice(0, 2)];
    const exif = cameraSegment(
      new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer()),
    );
    if (exif) segments.push(exif);
    // Retain a synthetic-source review signal without copying a signed
    // manifest onto a different file.
    for (let i = 0; i < file.size; i += 262144) {
      const chunk = await file.slice(i, i + 262272).arrayBuffer();
      const marker = new TextDecoder("latin1")
        .decode(chunk)
        .match(
          /digitalsourcetype\/(?:trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia)/i,
        );
      if (marker) {
        segments.push(
          new Uint8Array([255, 254, 0, marker[0].length + 2]),
          marker[0],
        );
        break;
      }
    }
    segments.push(jpeg.slice(2));
    return new File(segments, "spot.jpg", {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
