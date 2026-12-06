/**
 * HTML → PDF via Puppeteer. The same template renderer the browser uses
 * is printed here, so the file matches the preview.
 *
 * Local and Docker use the installed Chrome or the system Chromium path.
 * Vercel cannot fit a full Chrome download in a function, so that host
 * uses @sparticuz/chromium with puppeteer-core.
 */
import fs from 'fs';
import config from '../config/env.js';
import { renderCv, wrapDocument } from '../../../shared/templates/render.js';
import { logger } from '../utils/logger.js';

const css = fs.readFileSync(new URL('../../../shared/templates/cv.css', import.meta.url), 'utf8');

let browserPromise;

async function launchBrowser() {
  if (process.env.VERCEL) {
    const chromium = (await import('@sparticuz/chromium')).default;
    const puppeteer = (await import('puppeteer-core')).default;
    chromium.setGraphicsMode = false;
    return puppeteer.launch({
      args: puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
      executablePath: await chromium.executablePath(),
      headless: 'shell',
    });
  }

  const executablePath = config.puppeteerPath || undefined;
  if (executablePath) {
    const puppeteer = (await import('puppeteer-core')).default;
    return puppeteer.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
  }

  const puppeteer = (await import('puppeteer')).default;
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
}

async function getBrowser() {
  if (browserPromise) {
    try {
      const existing = await browserPromise;
      if (existing.connected) return existing;
    } catch {
      browserPromise = null;
    }
  }
  browserPromise = launchBrowser().catch((err) => {
    browserPromise = null;
    throw err;
  });
  return browserPromise;
}

export async function cvToPdf(cv, { photoSrc = '' } = {}) {
  const article = renderCv(cv, { forPdf: true, photoSrc, highlightWeak: false });
  const html = wrapDocument(article, css, cv.theme?.pageSize || 'A4');
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 20000 });
    const pdf = await page.pdf({
      format: cv.theme?.pageSize === 'Letter' ? 'Letter' : 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    return Buffer.from(pdf);
  } catch (err) {
    logger.error('PDF render failed', { message: err.message });
    browserPromise = null;
    await browser.close().catch(() => {});
    throw err;
  } finally {
    await page.close().catch(() => {});
  }
}
