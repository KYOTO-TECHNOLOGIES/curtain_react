// Keep multipart uploads below the existing frontend proxy's 1 MB request limit.
const MAX_UPLOAD_BYTES = 800 * 1024;

export async function prepareFabricPhoto(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES) return file;
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    let scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
    for (let attempt = 0; attempt < 6; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
      }
      scale *= 0.7;
    }
    throw new Error('Photo too large');
  } catch {
    throw new Error('Could not prepare this photo.');
  } finally {
    URL.revokeObjectURL(source);
  }
}
