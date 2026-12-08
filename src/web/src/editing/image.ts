// Reads a picked image as a data URL so it can live in the spec. Raster images are scaled down to keep the JSON small.
export function readImage(file: File, maxPx: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const url = reader.result as string;
      if (file.type === "image/svg+xml") { resolve(url); return; }
      const img = new Image();
      img.onerror = () => reject(new Error("Not an image"));
      img.onload = () => {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  });
}

// Opens the file picker and resolves with the scaled image, or null if cancelled.
export function pickImage(maxPx: number): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/gif,image/svg+xml,image/webp";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) { resolve(null); return; }
      readImage(f, maxPx).then(resolve, () => resolve(null));
    };
    input.click();
  });
}

export const isImageUrl = (v?: string) => !!v && /^(data:image\/|https?:\/\/)/.test(v);
