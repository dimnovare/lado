// A phone photo has 3 to 10 MB and tells where it was taken. Before it leaves the phone it is made smaller; that also leaves the place out.

const MOST = 2400, FINE = 1.2 * 1024 * 1024;

export async function smaller(file: File): Promise<File> {
  const heic = /\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type);
  if (!(file.type.startsWith("image/") || heic)) return file;
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, MOST / Math.max(picture.width, picture.height));
    if (k === 1 && file.size <= FINE && !heic && file.type !== "image/jpeg") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * k); canvas.height = Math.round(picture.height * k);
    const draw = canvas.getContext("2d")!;
    draw.fillStyle = "#fff"; draw.fillRect(0, 0, canvas.width, canvas.height); draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
    return blob ? new File([blob], file.name, { type: "image/jpeg" }) : file;
  } catch {
    // The browser cannot open it, for example an iPhone photo on Windows. The server says so.
    return file;
  }
}
