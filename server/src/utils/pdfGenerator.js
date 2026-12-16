import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { env } from '../config/env.js';

let browserPromise = null;

function findBrowserExecutable() {
  if (env.chromePath && fs.existsSync(env.chromePath)) {
    return env.chromePath;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/opt/google/chrome/chrome',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('No Chrome/Edge executable found. Set CHROME_PATH in .env.');
}

async function getBrowser() {
  if (!browserPromise) {
    const executablePath = findBrowserExecutable();
    browserPromise = puppeteer
      .launch({
        executablePath,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

export async function closePdfBrowser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b) await b.close();
    browserPromise = null;
  }
}

/**
 * Generates a print-ready PDF buffer directly from rendered HTML so preview === final PDF.
 */
export async function generatePdfBufferFromHtml(html, pageFormat = 'A4') {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.evaluate(async () => {
      if (window.__assetsCleanReady) {
        await Promise.race([
          window.__assetsCleanReady,
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      }
    });

    const pdfOptions = {
      printBackground: true,
      preferCSSPageSize: true,
    };

    if (pageFormat === 'ID_CARD') {
      pdfOptions.width = '54mm';
      pdfOptions.height = '85.6mm';
      pdfOptions.margin = { top: 0, right: 0, bottom: 0, left: 0 };
    } else if (pageFormat === 'VISITING_CARD') {
      pdfOptions.width = '94.9mm';
      pdfOptions.height = '56.8mm';
      pdfOptions.margin = { top: 0, right: 0, bottom: 0, left: 0 };
    } else {
      pdfOptions.format = 'A4';
    }

    const uint8 = await page.pdf(pdfOptions);
    return Buffer.from(uint8);
  } finally {
    await page.close();
  }
}

/**
 * Generates a high-resolution image buffer (PNG or 100%-quality JPEG) of a single card side.
 */
export async function generateImageBufferFromHtml(html, selector = '.vcard', format = 'png') {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    // ~480 DPI (5x 96 CSS DPI) for ultra-sharp PVC card & print output
    await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 5 });
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.evaluate(async () => {
      if (window.__assetsCleanReady) {
        await Promise.race([
          window.__assetsCleanReady,
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      }
    });

    const target = await page.$(selector);
    if (!target) {
      throw new Error(`Card element "${selector}" not found for image export.`);
    }
    const isJpeg = format === 'jpeg' || format === 'jpg';
    const uint8 = await target.screenshot(
      isJpeg ? { type: 'jpeg', quality: 100, omitBackground: false } : { type: 'png', omitBackground: false }
    );
    return Buffer.from(uint8);
  } finally {
    await page.close();
  }
}

export async function generatePngBufferFromHtml(html, selector = '.vcard') {
  return generateImageBufferFromHtml(html, selector, 'png');
}

export async function generateJpgBufferFromHtml(html, selector = '.vcard') {
  return generateImageBufferFromHtml(html, selector, 'jpeg');
}
