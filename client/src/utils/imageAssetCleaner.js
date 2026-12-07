/**
 * Cleans uploaded or existing signature and official stamp/seal raster images:
 * - Removes solid white/grey paper backgrounds or solid black/dark backgrounds
 * - Converts light/inverted ink on dark backgrounds into crisp dark navy ink
 * - Trims excess empty transparent margins so signatures & seals scale cleanly
 * - Leaves SVG files untouched
 */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

export function cleanAssetCanvas(sourceImage, maxDim = 900) {
  const srcW = sourceImage.naturalWidth || sourceImage.width;
  const srcH = sourceImage.naturalHeight || sourceImage.height;
  if (!srcW || !srcH) return null;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceImage, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Sample border pixels (edges + corners) to detect background type
  const borderR = [];
  const borderG = [];
  const borderB = [];
  let borderTotal = 0;
  let borderTransparent = 0;

  const samplePixel = (x, y) => {
    const idx = (y * width + x) * 4;
    borderTotal += 1;
    if (data[idx + 3] < 32) {
      borderTransparent += 1;
    } else {
      borderR.push(data[idx]);
      borderG.push(data[idx + 1]);
      borderB.push(data[idx + 2]);
    }
  };

  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));
  for (let x = 0; x < width; x += stepX) {
    samplePixel(x, 0);
    samplePixel(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    samplePixel(0, y);
    samplePixel(width - 1, y);
  }

  const alreadyTransparent = borderTotal > 0 && borderTransparent / borderTotal >= 0.55;

  if (!alreadyTransparent && borderR.length > 0) {
    const bgR = median(borderR);
    const bgG = median(borderG);
    const bgB = median(borderB);
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    if (bgLum < 75) {
      // Dark/black background (e.g. transparent PNG converted to JPEG with black bg)
      let fgLumSum = 0;
      let fgCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 16) continue;
        const dr = data[i] - bgR;
        const dg = data[i + 1] - bgG;
        const db = data[i + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist > 28) {
          fgLumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          fgCount += 1;
        }
      }
      const isLightInkOnDark = fgCount > 0 && fgLumSum / fgCount > 135;

      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 16) {
          data[i + 3] = 0;
          continue;
        }
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const dr = r - bgR;
        const dg = g - bgG;
        const db = b - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);

        if (dist <= 16) {
          data[i + 3] = 0;
        } else {
          const factor = Math.min(1, (dist - 16) / 26);
          data[i + 3] = Math.round(a * factor);
          if (isLightInkOnDark) {
            // Convert white/light signature strokes into crisp dark ink for white cards/paper
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const inkBoost = Math.max(0, Math.min(1, 1 - (lum - 140) / 115));
            data[i] = Math.round(15 + inkBoost * 15);
            data[i + 1] = Math.round(23 + inkBoost * 20);
            data[i + 2] = Math.round(42 + inkBoost * 35);
          }
        }
      }
    } else if (bgLum >= 145) {
      // Light/white/greyish paper background
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 16) {
          data[i + 3] = 0;
          continue;
        }
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const chroma = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const dr = r - bgR;
        const dg = g - bgG;
        const db = b - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);

        // Paper shadow or uniform paper near background luminance & low color saturation
        const isNeutralPaper = chroma < 18 && lum > bgLum - 42;
        const strength = isNeutralPaper
          ? Math.max(0, dist - 26)
          : Math.max(dist - 14, (bgLum - lum) * 1.1, chroma * 1.35);

        if (strength <= 16) {
          data[i + 3] = 0;
        } else if (strength < 48) {
          data[i + 3] = Math.round(a * ((strength - 16) / 32));
        }
      }
    } else {
      // Mid-tone background
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 16) {
          data[i + 3] = 0;
          continue;
        }
        const dr = data[i] - bgR;
        const dg = data[i + 1] - bgG;
        const db = data[i + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= 24) {
          data[i + 3] = 0;
        } else if (dist < 52) {
          data[i + 3] = Math.round(a * ((dist - 24) / 28));
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  // Trim excess transparent margins around the ink
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX - minX >= 4 && maxY - minY >= 4) {
    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(width - cx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(height - cy, maxY - minY + 1 + pad * 2);

    const trimmed = document.createElement('canvas');
    trimmed.width = cw;
    trimmed.height = ch;
    trimmed.getContext('2d').drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
    return trimmed;
  }

  return canvas;
}

export async function cleanImageFileForUpload(file) {
  if (!file) return file;
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');
  if (isSvg) return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const cleanedCanvas = cleanAssetCanvas(img);
    if (!cleanedCanvas) return file;

    const blob = await new Promise((resolve) => cleanedCanvas.toBlob(resolve, 'image/png'));
    if (!blob) return file;

    const baseName = (file.name || 'asset').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}-clean.png`, { type: 'image/png' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function cleanImageUrlToFile(imageUrl, filename = 'asset-clean.png') {
  const img = await loadImage(imageUrl);
  const cleanedCanvas = cleanAssetCanvas(img);
  if (!cleanedCanvas) {
    throw new Error('Unable to process image.');
  }
  const blob = await new Promise((resolve) => cleanedCanvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Unable to export cleaned PNG.');
  }
  return new File([blob], filename, { type: 'image/png' });
}
