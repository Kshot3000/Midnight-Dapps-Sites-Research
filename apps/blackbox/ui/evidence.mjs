const maxBytes = 5 * 1024 * 1024;
const maxPixels = 12_000_000;

function toPng(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("The browser could not re-encode this image."));
  }, "image/png"));
}

export function sampleImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 840;
  canvas.height = 440;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e8e8e3";
  ctx.fillRect(0, 0, 840, 440);
  ctx.fillStyle = "#15231e";
  ctx.fillRect(48, 52, 64, 8);
  ctx.font = "600 22px system-ui";
  ctx.fillText("SIMULATED EVIDENCE", 48, 105);
  ctx.font = "700 42px system-ui";
  ctx.fillText("Sample oversight record", 48, 178);
  ctx.font = "24px system-ui";
  ctx.fillText("Fictional material for the BlackBox demonstration.", 48, 235);
  ctx.fillStyle = "#57665d";
  ctx.fillText("No incident or organization is represented.", 48, 278);
  return toPng(canvas);
}

export async function cleanImage(file) {
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error("Choose a fictional image between 1 byte and 5 MB.");
  }
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => byte === header[index]);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  if (!png && !jpeg) throw new Error("Use a fictional PNG or JPEG image.");
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > maxPixels) throw new Error("Choose an image below 12 megapixels.");
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return await toPng(canvas);
  } finally {
    image.close();
  }
}
