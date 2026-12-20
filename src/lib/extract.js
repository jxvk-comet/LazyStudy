// Reads study material entirely in the browser.

export const ACCEPT = ".pdf,.docx,.txt,.md,.markdown,.jpg,.jpeg,.png,.webp,.heic,image/*";
const MAX_FILE = 25 * 1024 * 1024;
const MAX_SCAN_PAGES = 6;

const ext = name => (name.split(".").pop() || "").toLowerCase();
export const isImageFile = f => f.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "heic"].includes(ext(f.name));
export const isSupported = f => isImageFile(f) || ["pdf", "docx", "txt", "md", "markdown"].includes(ext(f.name));

let pdfjsPromise;
async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

function canvasToImage(canvas) {
  const url = canvas.toDataURL("image/jpeg", 0.82);
  return { mimeType: "image/jpeg", data: url.split(",")[1], preview: url };
}

async function imageFromFile(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  let source = bitmap;
  if (!source) {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("unsupported image"));
      img.src = URL.createObjectURL(file);
    });
  }
  const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  bitmap?.close?.();
  return canvasToImage(canvas);
}

async function readPdf(file) {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str + (item.hasEOL ? "\n" : "");
    }
    pages.push(text.trim());
  }
  const text = pages.join("\n\n");
  const scanned = text.replace(/\s/g, "").length < 80 * doc.numPages;
  const images = [];
  if (scanned) {
    for (let n = 1; n <= Math.min(doc.numPages, MAX_SCAN_PAGES); n++) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1600 / Math.max(vp.width, vp.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport, canvas }).promise;
      images.push(canvasToImage(canvas));
    }
  }
  return { text: scanned ? "" : text, pages: doc.numPages, images, scanned };
}

async function readDocx(file) {
  const mod = await import("mammoth/mammoth.browser.js");
  const mammoth = mod.default || mod;
  const out = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { text: out.value || "" };
}

export async function readFile(file) {
  if (file.size > MAX_FILE) throw new Error("> 25 MB");
  const e = ext(file.name);
  if (isImageFile(file)) {
    const img = await imageFromFile(file);
    return { text: "", images: [img], image: true };
  }
  if (e === "pdf") return readPdf(file);
  if (e === "docx") return readDocx(file);
  if (["txt", "md", "markdown"].includes(e)) return { text: await file.text() };
  throw new Error("format");
}

export const countWords = text => (text.match(/\S+/g) || []).length;
