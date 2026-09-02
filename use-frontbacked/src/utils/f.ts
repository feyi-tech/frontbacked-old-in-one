import theme from "../theme";
import { ERROR_X, STORAGE_KEYS } from "./c";
import CustomError from "./CustomError";

export const nullOrEmpty = (d: any) => {
    return !d || d.length == 0
}
export const isVoid = (value: any) => {
    return value === undefined || value === null
}
export const isValidEmail = (email: string) => {
    return /^(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/.test(email)
}

export const isValidPhone = (phone: string) => {
    return /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/.test(phone)
}

export const USE_SOFT_BAKER_RESOLVE_PREFIX: string = "USE_SOFT_BAKER_RESOLVE_"
export const USE_SOFT_BAKER_REJECT_PREFIX: string = "USE_SOFT_BAKER_REJECT_"

export const promiseResolvePending = (promiseId: string): boolean => {
    return (window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`] != undefined
}
export const promiseRejectPending = (promiseId: string): boolean => {
    return (window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`] != undefined
}

export const savePromise = (promiseId: string, resolve: (x: any) => void, reject: (y: any) => any, pollInterval: number = 200): void => {
    (window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`] = resolve;
    (window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`] = reject;
}

export const resolvePromise = (promiseId: string, data: any): void => {
    if((window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`]) {
        (window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`](data)
        delete (window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`]
        delete (window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`]
    }
}

export const rejectPromise = (promiseId: string, error: any): void => {
    if((window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`]) {
        (window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`](error)
        delete (window as any)[`${USE_SOFT_BAKER_RESOLVE_PREFIX}${promiseId}`]
        delete (window as any)[`${USE_SOFT_BAKER_REJECT_PREFIX}${promiseId}`]
    }
}

export const updateLogSettings = (enableLog?: boolean | null) => {
    if(enableLog) {
        localStorage.setItem(STORAGE_KEYS.ENABLED_LOG, "true")

    } else {
        localStorage.setItem(STORAGE_KEYS.ENABLED_LOG, "false")
    }
}
export const consoleLog = (...args: any[]) => {
  // Check if the environment is not Windows
  if(typeof window === 'undefined') {
    console.log(...args);
    return
  }

  // Check if logging has been disabled
  const isEnabled = localStorage.getItem(STORAGE_KEYS.ENABLED_LOG) === "true";

  // If not disabled and not in a Windows environment, call the normal console.log
  if (isEnabled) {
    console.log(...args);
  }
}

export const whatsappLink = (phoneNumber?: string | null, message?: string, isWeb?: boolean): string => {
    if(message) {
        //message = `?text=${message.replaceAll("\n", "%0A")}`.replaceAll(" ", "%20")/*
        try {
            message = `${message.replace(/\n/g, "%0A")}`.replace(/[ ]/g, "%20")

        } catch(e: any) {}
    }
    
    return isWeb? `https://web.whatsapp.com/send/?phone=${phoneNumber || ""}&text=${message || ""}&type=phone_number&app_absent=0` 
    : 
    `https://wa.me/${phoneNumber || ""}?text=${message || ""}`
}

const isAppleMobileDevice = (): boolean => {
  if (typeof navigator === "undefined") return false;

  const userAgent = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  return /iPad|iPhone|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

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
}

const shareBlob = async (blob: Blob, fileName: string): Promise<boolean> => {
  const shareApi = typeof navigator !== "undefined" ? (navigator as any).share : null;
  const canShare = typeof navigator !== "undefined" ? (navigator as any).canShare : null;

  if (!shareApi || typeof File === "undefined") return false;

  const file = new File([blob], fileName, { type: blob.type || "application/octet-stream" });
  const shareData = { files: [file], title: fileName };

  if (canShare && !canShare.call(navigator, shareData)) return false;

  await shareApi.call(navigator, shareData);
  return true;
}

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
}

const downloadBlob = async (blob: Blob, fileName: string): Promise<void> => {
  if (isAppleMobileDevice()) {
    await promptAppleMobileSave(blob, fileName);
    return;
  }

  openBlobInBrowser(blob, fileName);
}

export const downloadSvgAsImage = (svgString: string, format: 'png' | 'jpeg' = 'png', fileName = 'downloadedImage'): Promise<string> => {
    return new Promise((resolve, reject) => {
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml' });
      const svgUrl = URL.createObjectURL(svgBlob);
    
      const img = new Image();
      img.crossOrigin = "anonymous";
    
      img.onload = async function () {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const context = canvas.getContext('2d');

          if (context) {
            context.drawImage(img, 0, 0);

            const dataUrl = canvas.toDataURL(`image/${format}`);
            const imageBlob = dataURLToBlob(dataUrl);
            URL.revokeObjectURL(svgUrl);
            await downloadBlob(imageBlob, `${fileName}.${format}`);
            resolve(dataUrl)
    
          } else {
            reject(new Error("Unsupported Browser. Please try to download from another browser."))
          }
        } catch (error) {
          URL.revokeObjectURL(svgUrl);
          reject(error)
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(svgUrl);
        reject(new Error("Failed to render the SVG for download."))
      };
    
      img.src = svgUrl;
    })
}
    
function dataURLToBlob(dataURL: string): Blob {
    const arr = dataURL.split(',');
    const mime = arr[0].match(/:(.*?);/)![1];
    const bstr = atob(arr[1]);
    var n = bstr.length;
    const u8arr = new Uint8Array(n);

    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }

    return new Blob([u8arr], { type: mime });
}

export function extractNumberFromString(text: string) {
    if(!text) return null
    text = `${text}`
    // Define a regular expression to match numbers with decimals and optional commas as thousands separators
    const numberRegex = /\D+/g;
    const numParts = text.split(".")
    const mantissa = numParts[0].replace(numberRegex, '')
    const decimals = numParts.length > 1? numParts[1].replace(numberRegex, '') : null
    if(mantissa && mantissa.length > 0) {
      var result = mantissa
      if(decimals) result += `.${decimals}`
      return Number(result)
    }
    return null
}

export const getColor = (isDarkMode: boolean | undefined, colorName: string) => {
    const color = theme[colorName]
    if(color) {
        return isDarkMode === true? color.dark : color.light

    } else {
        return ""
    }
}

export const decimalsText = (d: number): string => {
    // Check if the input is a non-negative integer
    if (Number.isInteger(d) && d >= 0) {
        // Use string concatenation to create the string representation
        return '1' + '0'.repeat(d);
    } else {
        // Handle invalid input, you might want to throw an error or handle it differently
        throw new Error('Input must be a non-negative integer.');
    }
};

export const getError = (error: any, defaultMessage?: string | null) => {
    var message = defaultMessage, code = "none"
    if (error.response) {
        // The request was made and the server responded with a status code
        // that falls out of the range of 2xx
        message = error.response?.data?.error || defaultMessage || ERROR_X
        code = error.response.data.code || "none"

    } else if (error.request) {
        // The request was made but no response was received
        message = "No response received from the server. Try again later"

    } else if(error.message) {
        // Something happened in setting up the request that triggered an Error
        message = error.message
    }
    return message? new CustomError(message, code) : null
}

export const emptyNumber = (n: any) => {
    return isNaN(n) || n == 0
}

export const amountFormatDefault = (
    v: number,
    minFD?: number,
    maxFD?: number,
    noZeroDecimals?: boolean
): string => {
    if (isNaN(v)) return "0.00";

    const resolvedMaxFD = maxFD ?? 2;
    const resolvedMinFD = noZeroDecimals ? 0 : (minFD ?? 2);

    const factor = Math.pow(10, resolvedMaxFD);
    const roundedValue = Math.floor(v * factor) / factor;

    // Format first
    let formatted = roundedValue.toLocaleString("en", {
        minimumFractionDigits: resolvedMinFD,
        maximumFractionDigits: resolvedMaxFD
    });

    // Remove trailing `.0`, `.00`, etc. if noZeroDecimals is true
    if (noZeroDecimals) {
        if (formatted.includes('.')) {
            // Remove only if all decimal digits are zero
            const [intPart, decimalPart] = formatted.split('.');
            if (/^0+$/.test(decimalPart)) {
                formatted = intPart;
            }
        }
    }

    return formatted;
};

export const isBrowser = () => {
    return typeof window !== "undefined"
}
