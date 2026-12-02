'use strict';

self.onmessage = async ({ data }) => {
  let image;
  try {
    image = await createImageBitmap(data, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' });
    const variants = {};
    for (const [mode, width, radius] of [['clear', 960, 0], ['light', 192, 3], ['heavy', 96, 7]]) {
      const height = Math.round(width * 9 / 16);
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (radius) ctx.filter = `blur(${radius}px)`;
      const pad = radius * 3;
      ctx.drawImage(image, -pad, -pad, width + pad * 2, height + pad * 2);
      variants[mode] = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
    }
    self.postMessage(variants);
  } catch {
    self.postMessage(null);
  } finally {
    image?.close();
  }
};
