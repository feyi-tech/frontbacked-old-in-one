
export const getUrl = (file: File | string) => {
    
    let url: string;
  
    if (typeof file === "string") {
      url = file;

    } else {
      url = URL.createObjectURL(file);
    }

    return url
}

export const isPdf = (file: File | string) => {
    let url = getUrl(file)

    return url.toLowerCase().endsWith(".pdf") || (file instanceof File && file.type === "application/pdf");
}

export const isImage = (file: File | string) => {
    let url = getUrl(file)

    return /\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(url) || (file instanceof File && file.type.startsWith("image/"));
}

export const fileUrl = (file: File | string) => {
    let url: string;
  
    if (typeof file === "string") {
      url = file;
    } else {
      url = URL.createObjectURL(file);
    }
  
    if (isPdf(file)) {
      return `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true`;
    }
  
    if (isImage(file)) {
      return url;
    }
  
    return "/unsupported_file.jpg"; // Not a previewable file
};

export const scrollToEnd = (element: any) => {
  if (!element) return;
  element.scrollTop = element.scrollHeight;
}