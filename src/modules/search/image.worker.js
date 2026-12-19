'use strict';

// One short-lived process per accepted request. All decoding stays outside Express.
const sharp = require('sharp');
const path = require('node:path');
const fs = require('node:fs');
const reader = require('zxing-wasm/reader');
const { createWorker, OEM, PSM } = require('tesseract.js');
const english = require('@tesseract.js-data/eng');

sharp.concurrency(1);
sharp.cache(false);

async function decode(buffer) {
  const image = sharp(buffer, { limitInputPixels: 12000000, failOn: 'warning', sequentialRead: true });
  const { width, height, pages, format, depth } = await image.metadata();
  if (!['jpeg', 'png', 'webp'].includes(format) || !width || !height || width > 6000 || height > 6000 ||
      width * height > 12000000 || pages > 1 || depth !== 'uchar') throw Error('Unsupported image');
  return image.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#fff' }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function recognize({ data, info }) {
  reader.prepareZXingModule({ overrides: {
    wasmBinary: fs.readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm')),
  } });
  const { width, height } = info;
  const codes = await reader.readBarcodes({ width, height, data: new Uint8ClampedArray(data) },
    { maxNumberOfSymbols: 4, tryHarder: false });
  const png = await sharp(data, { raw: info }).greyscale().normalize().png().toBuffer();
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    langPath: path.join(english.langPath, '..', '4.0.0_best_int'), cacheMethod: 'none',
    errorHandler: () => process.exit(1),
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const { data: result } = await worker.recognize(png);
    return { text: result.text.slice(0, 1500), codes: codes.map(c => c.text).slice(0, 4) };
  } finally {
    await worker.terminate();
  }
}

process.once('message', async buffer => {
  const decoded = await decode(buffer).catch(() => null);
  process.send(decoded ? await recognize(decoded) : { invalid: true }, () => process.exit(0));
});
