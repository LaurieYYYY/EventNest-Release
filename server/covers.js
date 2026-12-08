import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import multer from 'multer';
import sharp from 'sharp';

const maxUploadBytes = 2 * 1024 * 1024;
const maxOutputBytes = 1024 * 1024;
const maxPixels = 16_000_000;
const maxDimension = 1600;
const coverPath = /^\/media\/([a-f0-9]{32}\.webp)$/;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const multipart = multer({
  limits: { fileSize: maxUploadBytes + 1, files: 1, fields: 0, parts: 2, fieldNameSize: 32 },
}).single('cover');

function isWebp(bytes) {
  return bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
}

function imageFormat(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.subarray(0, 8).equals(pngSignature)) return 'png';
  return isWebp(bytes) ? 'webp' : null;
}

// Some PNG decoders expose only the first frame of APNG. Check the animation chunk directly.
function animatedPng(bytes) {
  for (let offset = 8; offset + 12 <= bytes.length;) {
    if (bytes.toString('latin1', offset + 4, offset + 8) === 'acTL') return true;
    offset += 12 + bytes.readUInt32BE(offset);
  }
  return false;
}

const tooLarge = { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Choose an image of 2 MiB or less.' };
const unsupported = { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Choose a JPEG, PNG or WebP image.' };
const invalid = { status: 422, code: 'VALIDATION_ERROR', message: 'Choose a valid, still image with at most 16 megapixels.' };
const missing = { status: 400, code: 'BAD_REQUEST', message: 'Submit exactly one cover file.' };

export async function processCover(request, response) {
  if (!request.is('multipart/form-data')) {
    return { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Upload the cover as multipart/form-data.' };
  }
  if (Number(request.get('Content-Length')) > maxUploadBytes + 16 * 1024) return tooLarge;
  // Release a processing slot even if an incomplete request keeps sending data slowly.
  const deadline = setTimeout(() => request.destroy(), 30_000).unref();
  try {
    await new Promise((resolve, reject) => multipart(request, response, (error) => {
      if (error) reject(error);
      else resolve();
    }));
  } catch (error) {
    if (error.code === 'LIMIT_FILE_SIZE') return tooLarge;
    return missing;
  } finally {
    clearTimeout(deadline);
  }
  const bytes = request.file?.buffer;
  if (!bytes) return missing;
  if (bytes.length > maxUploadBytes) return tooLarge;
  const format = imageFormat(bytes);
  if (!format) return unsupported;

  try {
    const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning' });
    const metadata = await image.metadata();
    const animatedWebp = format === 'webp' && bytes.toString('latin1', 12, 16) === 'VP8X' && (bytes[20] & 2);
    if (metadata.format !== format || metadata.pages > 1 ||
        animatedWebp || (format === 'png' && animatedPng(bytes)) || metadata.width * metadata.height > maxPixels) return invalid;
    const output = await image.autoOrient()
      .resize(maxDimension, maxDimension, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer();
    if (output.length > maxOutputBytes) {
      return { status: 422, code: 'VALIDATION_ERROR', message: 'This image is too detailed. Try a smaller image.' };
    }
    return { output };
  } catch {
    return invalid;
  }
}

export function createCoverStorage(uploadDir) {
  const directory = resolve(uploadDir);

  async function checkDirectory() {
    if (!(await lstat(directory)).isDirectory()) throw new Error('Invalid upload directory.');
  }

  async function remove(url) {
    const match = coverPath.exec(url);
    if (!match) return;
    try {
      await checkDirectory();
      await unlink(join(directory, match[1]));
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Cover cleanup failed.', error.code ?? error.name);
    }
  }

  return {
    remove,
    async write(bytes) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await checkDirectory();
      const name = `${randomBytes(16).toString('hex')}.webp`;
      const url = `/media/${name}`;
      const file = await open(join(directory, name), 'wx', 0o600);
      try {
        try {
          await file.writeFile(bytes);
          await file.sync();
        } finally {
          await file.close();
        }
      } catch (error) {
        await remove(url);
        throw error;
      }
      return url;
    },
    async read(url) {
      const match = coverPath.exec(url);
      if (!match) return null;
      try {
        await checkDirectory();
        const file = await open(join(directory, match[1]), constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
          const stat = await file.stat();
          if (!stat.isFile() || stat.size > maxOutputBytes) return null;
          const bytes = await file.readFile();
          return isWebp(bytes) ? bytes : null;
        } finally {
          await file.close();
        }
      } catch (error) {
        if (!['ENOENT', 'ELOOP', 'ENOTDIR'].includes(error.code)) {
          console.error('Cover read failed.', error.code ?? error.name);
        }
        return null;
      }
    },
  };
}
