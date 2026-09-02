export const isAppleMobileDevice = (): boolean => {
  if (typeof navigator === "undefined") return false;

  const userAgent = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  return /iPad|iPhone|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
};

export const dataUrlToBlob = (dataUrl: string): Blob => {
  const [header, data] = dataUrl.split(",");
  const mimeType = header.match(/:(.*?);/)?.[1] || "application/octet-stream";
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
};

const openBlobInBrowser = (blob: Blob, fileName: string, openInNewTab = false): void => {
  const objectUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = objectUrl;
  downloadLink.rel = "noopener";
  downloadLink.style.display = "none";

  if (openInNewTab) {
    downloadLink.target = "_blank";
  } else {
    downloadLink.download = fileName;
  }

  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);

  setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
};

const shareBlob = async (blob: Blob, fileName: string): Promise<boolean> => {
  const shareApi = typeof navigator !== "undefined" ? (navigator as any).share : null;
  const canShare = typeof navigator !== "undefined" ? (navigator as any).canShare : null;

  if (!shareApi || typeof File === "undefined") return false;

  const file = new File([blob], fileName, { type: blob.type || "application/octet-stream" });
  const shareData = { files: [file], title: fileName };

  if (canShare && !canShare.call(navigator, shareData)) return false;

  await shareApi.call(navigator, shareData);
  return true;
};

const promptAppleMobileSave = (blob: Blob, fileName: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:2147483647",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "padding:24px",
      "background:rgba(15,23,42,0.58)",
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
    ].join(";");

    const dialog = document.createElement("div");
    dialog.style.cssText = [
      "width:min(360px,100%)",
      "border-radius:12px",
      "background:#fff",
      "box-shadow:0 20px 60px rgba(15,23,42,0.3)",
      "padding:18px",
      "color:#111827",
      "text-align:left",
    ].join(";");

    const title = document.createElement("div");
    title.textContent = "File ready";
    title.style.cssText = "font-size:17px;font-weight:700;margin-bottom:8px;";

    const body = document.createElement("div");
    body.textContent = "Choose where to save this file.";
    body.style.cssText = "font-size:14px;line-height:1.45;color:#4b5563;margin-bottom:16px;";

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:10px;justify-content:flex-end;";

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    cancelButton.style.cssText = [
      "border:0",
      "border-radius:8px",
      "padding:10px 14px",
      "background:#f3f4f6",
      "color:#111827",
      "font-size:14px",
      "font-weight:600",
    ].join(";");

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = "Save File";
    saveButton.style.cssText = [
      "border:0",
      "border-radius:8px",
      "padding:10px 14px",
      "background:#2563eb",
      "color:#fff",
      "font-size:14px",
      "font-weight:700",
    ].join(";");

    const cleanup = () => {
      document.body.removeChild(overlay);
    };

    cancelButton.onclick = () => {
      cleanup();
      reject(new Error("File save was cancelled."));
    };

    saveButton.onclick = async () => {
      saveButton.setAttribute("disabled", "true");
      try {
        const shared = await shareBlob(blob, fileName);
        if (!shared) openBlobInBrowser(blob, fileName, true);
        cleanup();
        resolve();
      } catch (error: any) {
        cleanup();
        if (error?.name === "AbortError") {
          reject(new Error("File save was cancelled."));
          return;
        }
        openBlobInBrowser(blob, fileName, true);
        resolve();
      }
    };

    actions.appendChild(cancelButton);
    actions.appendChild(saveButton);
    dialog.appendChild(title);
    dialog.appendChild(body);
    dialog.appendChild(actions);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
  });
};

export const downloadBlob = async (blob: Blob, fileName: string): Promise<void> => {
  if (isAppleMobileDevice()) {
    await promptAppleMobileSave(blob, fileName);
    return;
  }

  openBlobInBrowser(blob, fileName);
};

export const downloadDataUrl = async (dataUrl: string, fileName: string): Promise<void> => {
  await downloadBlob(dataUrlToBlob(dataUrl), fileName);
};
