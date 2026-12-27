// Check the container and PCM layout before spending a speech request.
// Support optional WAV metadata chunks in addition to the browser's 44-byte header.
export function validRecording(buffer: ArrayBuffer, seconds = 20) {
  if (buffer.byteLength < 44 || buffer.byteLength > 2 * 1024 * 1024)
    return false;
  const data = Buffer.from(buffer);
  const tag = (offset: number) => data.toString("latin1", offset, offset + 4);
  if (
    tag(0) !== "RIFF" ||
    tag(8) !== "WAVE" ||
    data.readUInt32LE(4) !== data.length - 8
  )
    return false;
  let format = false,
    samples = false;
  let i = 12;
  while (i + 8 <= data.length) {
    const size = data.readUInt32LE(i + 4);
    const start = i + 8;
    if (start + size > data.length) return false;
    if (tag(i) === "fmt ") {
      if (
        format ||
        size < 16 ||
        data.readUInt16LE(start) !== 1 ||
        data.readUInt16LE(start + 2) !== 1 ||
        data.readUInt32LE(start + 4) !== 16000 ||
        data.readUInt32LE(start + 8) !== 32000 ||
        data.readUInt16LE(start + 12) !== 2 ||
        data.readUInt16LE(start + 14) !== 16
      )
        return false;
      format = true;
    } else if (tag(i) === "data") {
      if (!format || samples || size < 3200 || size > 32_000 * seconds || size % 2)
        return false;
      samples = true;
    }
    i = start + size + (size % 2);
  }
  return i === data.length && samples;
}
