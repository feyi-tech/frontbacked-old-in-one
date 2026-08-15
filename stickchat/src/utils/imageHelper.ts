
export const resizeImage = async (file: File, maxFileSizeInBytes: number, format?: string | null, quality?: number | null) => {
    return new Promise<{ base64: string, file: File }>((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = async (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          // Determine the number of channels in the image data
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const bytesPerPixel = imageData.data.length / (canvas.width * canvas.height);
  
          // Calculate the total number of pixels allowed based on the file size
          const totalPixelsAllowed = maxFileSizeInBytes / bytesPerPixel;
          const idealImageLength = Math.sqrt(totalPixelsAllowed); // Calculate the ideal side length of the square image
  
          // Resize the image accordingly while maintaining its aspect ratio
          let newWidth, newHeight;
          if (img.width >= img.height) {
            newWidth = idealImageLength;
            newHeight = img.height * (idealImageLength / img.width);
          } else {
            newHeight = idealImageLength;
            newWidth = img.width * (idealImageLength / img.height);
          }
  
          // Create a canvas to draw the resized image
          canvas.width = newWidth;
          canvas.height = newHeight;
          ctx.drawImage(img, 0, 0, newWidth, newHeight);
  
          // Convert canvas to Blob and create File object
          canvas.toBlob((blob) => {
            if (blob) {
              format = format? `${!format.startsWith("image/")? "image/" : ""}${format}` : file.type;
              const resizedFile = new File([blob], file.name, { type: file.type });
              resolve({ base64: canvas.toDataURL(format, quality || 1), file: resizedFile });
            }
          }, file.type);
        };
      };
      reader.onerror = error => reject(error);
    });
};