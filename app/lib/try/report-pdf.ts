// Server only. Renders the verified reference letter (adapted from the letters app) and
// reads the signed result back out of an uploaded letter.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { decodePDFRawStream, PDFArray, PDFContext, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString, PDFHexString, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB, type PDFObject } from 'pdf-lib';
import { detailLabel } from './input';
import type { VerifiedResult } from './builder';

/** The attachment holding Builder's signed result, exactly as Builder issued it. */
export const RESULT_ATTACHMENT = 'reclaim-signed-result.json';

const INK = rgb(0.13, 0.16, 0.24);
const MUTED = rgb(0.42, 0.45, 0.51);
const LIGHT_GREY = rgb(0.62, 0.65, 0.69);
const ACCENT = rgb(0, 0, 0.93);
const LINE = rgb(0.88, 0.90, 0.93);
const WIDTH = 595.28;
const HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT = WIDTH - MARGIN * 2;

function printable(value: string, font: PDFFont) {
  const characters = new Set(font.getCharacterSet());
  return Array.from(value).map(char => {
    if (char === '\n') return char;
    if (char === '\t') return '    ';
    const point = char.codePointAt(0)!;
    return characters.has(point) ? char : `[U+${point.toString(16).toUpperCase().padStart(4, '0')}]`;
  }).join('');
}

function linesFor(value: string, font: PDFFont, size: number, width: number, code = false): string[] {
  const lines: string[] = [];
  for (const paragraph of printable(value, font).split('\n')) {
    if (!paragraph) { lines.push(''); continue; }
    let line = '';
    const pieces = code ? Array.from(paragraph) : paragraph.split(/(?<=\s)/);
    for (const piece of pieces) {
      if (font.widthOfTextAtSize(line + piece, size) <= width) { line += piece; continue; }
      if (line) { lines.push(line.trimEnd()); line = ''; }
      for (const character of piece) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) { lines.push(line); line = ''; }
        line += character;
      }
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines;
}

class Layout {
  page!: PDFPage;
  y = 0;
  continuation = 'Reference letter';
  constructor(readonly doc: PDFDocument, readonly regular: PDFFont, readonly bold: PDFFont, readonly mono: PDFFont) {}

  newPage(title?: string) {
    this.page = this.doc.addPage([WIDTH, HEIGHT]);
    this.y = HEIGHT - MARGIN;
    if (title) {
      this.continuation = title;
      this.text(title, { size: 18, font: this.bold });
      this.y -= 15;
    }
  }

  ensure(height: number) {
    if (this.y - height < 62) this.newPage(`${this.continuation} (continued)`.replace(/( \(continued\))+$/, ' (continued)'));
  }

  text(value: string, options: { size?: number; font?: PDFFont; color?: RGB; width?: number; x?: number; code?: boolean } = {}) {
    const size = options.size ?? 10;
    const font = options.font ?? this.regular;
    for (const line of linesFor(value, font, size, options.width ?? CONTENT, options.code)) {
      this.ensure(size * 1.55);
      if (line) this.page.drawText(line, { x: options.x ?? MARGIN, y: this.y - size, font, size, color: options.color ?? INK });
      this.y -= size * 1.55;
    }
  }

  link(url: string, label = url) {
    for (const line of linesFor(label, this.regular, 9, CONTENT)) {
      this.ensure(15);
      const top = this.y;
      this.text(line, { size: 9, color: ACCENT });
      const annotation = this.doc.context.register(this.doc.context.obj({
        Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0],
        Rect: [MARGIN, top - 12, MARGIN + this.regular.widthOfTextAtSize(line, 9), top + 2],
        A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) },
      }));
      this.page.node.addAnnot(annotation);
    }
    this.y -= 8;
  }

  paragraph(value: string) { this.text(value); this.y -= 10; }
  subheading(value: string) { this.ensure(48); this.text(value, { size: 13, font: this.bold }); this.y -= 8; }
  label(value: string) { this.text(value, { font: this.bold, size: 8, color: MUTED }); }
  json(value: unknown) {
    const ascii = JSON.stringify(value, null, 2).replace(/[\u007f-\uffff]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
    this.text(ascii, { font: this.mono, size: 7.2, code: true });
  }
}

async function favicon(domain: string): Promise<Uint8Array | null> {
  // Only the source domain is sent, as in the letters app.
  const response = await fetch(`https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(domain)}`, { signal: AbortSignal.timeout(3_000) });
  if (!response.ok || !response.headers.get('content-type')?.includes('png')) return null;
  return new Uint8Array(await response.arrayBuffer());
}

export async function renderReportPdf(result: VerifiedResult, options: { requestedWebsite: string | null; verifyUrl: string }): Promise<Uint8Array> {
  const fonts = path.join(process.cwd(), 'app/lib/try/fonts');
  const [regularData, boldData, signatureData] = await Promise.all([
    readFile(path.join(fonts, 'NotoSans-Regular.ttf')),
    readFile(path.join(fonts, 'NotoSans-Bold.ttf')),
    readFile(path.join(fonts, 'Allura-Regular.ttf')),
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(regularData, { subset: true });
  const bold = await doc.embedFont(boldData, { subset: true });
  // Allura's contextual glyphs render blank in some readers when subset.
  const signatureFont = await doc.embedFont(signatureData);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const verifiedTimes = result.fields.flatMap(field => field.verifiedAt ? [Date.parse(field.verifiedAt)] : []);
  const issued = new Date(verifiedTimes.length ? Math.max(...verifiedTimes) : Date.now());
  const resultHash = createHash('sha256').update(result.signedResult).digest('hex');
  doc.setTitle('Verified by Reclaim Protocol');
  doc.setSubject('A verified reference letter with a signed Reclaim Protocol result');
  doc.setCreator('reclaimprotocol.org');
  doc.setProducer('Reclaim Protocol');
  doc.setCreationDate(issued);
  doc.setModificationDate(issued);
  doc.setLanguage('en');

  await doc.attach(Buffer.from(result.signedResult, 'utf8'), RESULT_ATTACHMENT, {
    mimeType: 'application/json',
    description: 'Builder-signed verification result (JWS), with the complete proofs. Verify with @reclaimprotocol/client.',
    creationDate: issued,
  });
  await doc.attach(Buffer.from(JSON.stringify(result.proofs, null, 2), 'utf8'), 'proofs.json', {
    mimeType: 'application/json',
    description: 'The proofs from the signed result, for reading. The signed result is authoritative.',
    creationDate: issued,
  });

  const out = new Layout(doc, regular, bold, mono);
  out.newPage();
  out.text('VERIFIED REFERENCE LETTER', { size: 9, font: bold, color: ACCENT });
  out.y -= 13;
  out.text('Verified by Reclaim Protocol', { size: 24, font: bold });
  out.y -= 12;
  out.text(`Issued ${issued.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} (UTC)`, { size: 9, color: MUTED });
  out.y -= 20;
  out.paragraph('To whom it may concern,');
  const signedSources = result.fields.some(field => field.sourceUrl);
  out.paragraph(signedSources
    ? 'This letter has been prepared at the sender’s request for your consideration. The details below have been cryptographically verified against the stated online sources using Reclaim Protocol. A signed verification result is attached so that you can independently check the information presented. Reclaim Protocol (reclaimprotocol.org) is an open source data verification system.'
    : 'This letter has been prepared at the sender’s request for your consideration. The details below are supported by signed Reclaim Protocol proofs. The website shown was supplied by the sender; its URL is not part of every signed proof. A signed verification result is attached so that you can independently check the information presented. Reclaim Protocol (reclaimprotocol.org) is an open source data verification system.');
  out.y -= 8;

  const domains = [...new Set(result.fields.flatMap(field => field.sourceUrl ? [new URL(field.sourceUrl).hostname] : []))];
  const requestedOnly = !domains.length;
  if (requestedOnly && options.requestedWebsite) {
    try { domains.push(new URL(options.requestedWebsite).hostname); } catch { /* No website box. */ }
  }
  const icons = await Promise.all(domains.map(domain => favicon(domain).catch(() => null)));
  for (const [index, domain] of domains.entries()) {
    const height = Math.max(68, 35 + linesFor(domain, bold, 15, CONTENT - 80).length * 23.25);
    out.ensure(height + 15);
    const top = out.y;
    out.page.drawRectangle({ x: MARGIN, y: top - height, width: CONTENT, height, color: rgb(0.975, 0.978, 0.99), borderColor: LINE, borderWidth: 1 });
    let iconDrawn = false;
    try {
      const data = icons[index];
      if (data) {
        const icon = await doc.embedPng(data);
        const scaled = icon.scaleToFit(28, 28);
        out.page.drawImage(icon, { x: MARGIN + 18, y: top - 48, width: scaled.width, height: scaled.height });
        iconDrawn = true;
      }
    } catch { /* A missing favicon must not prevent the letter. */ }
    if (!iconDrawn) {
      out.page.drawCircle({ x: MARGIN + 30, y: top - 35, size: 15, color: rgb(0.9, 0.9, 1) });
      out.page.drawText(domain.charAt(0).toUpperCase(), { x: MARGIN + 25, y: top - 40, font: bold, size: 13, color: ACCENT });
    }
    out.y = top - 12;
    out.text(requestedOnly ? 'REQUESTED WEBSITE (SUPPLIED BY SENDER)' : 'SOURCE OF VERIFIED INFORMATION', { size: 8, font: bold, color: MUTED, x: MARGIN + 63, width: CONTENT - 80 });
    out.text(domain, { size: 15, font: bold, x: MARGIN + 63, width: CONTENT - 80 });
    out.y = top - height - 15;
  }

  for (const field of result.fields) {
    const valueLines = linesFor(field.value, bold, 18, CONTENT);
    out.ensure(Math.min(150, 53 + valueLines.length * 28));
    out.text(detailLabel(field.name), { font: bold, size: 14 });
    out.text(field.value || '(empty)', { font: bold, size: 18 });
    out.y -= 3;
    out.text(field.sourceUrl ?? 'Source URL not included in the signed proof.', { size: 8.5, color: LIGHT_GREY });
    out.y -= 8;
    out.page.drawLine({ start: { x: MARGIN, y: out.y }, end: { x: WIDTH - MARGIN, y: out.y }, thickness: 0.5, color: LINE });
    out.y -= 10;
  }

  out.ensure(120);
  out.y -= 4;
  out.text('Yours sincerely,');
  out.y -= 4;
  out.text('Madhavan Malolan', { font: signatureFont, size: 34 });
  out.text('CEO, Reclaim Protocol', { size: 10 });
  out.y -= 5;
  out.link('mailto:madhavan@reclaimprotocol.org', 'For questions: madhavan@reclaimprotocol.org');
  out.y -= 10;
  out.ensure(80);
  out.subheading('Verify this letter');
  out.paragraph('Upload this PDF to check the attached signed result and see the verified details:');
  out.link(options.verifyUrl);

  out.newPage('Signed verification result');
  out.subheading(`Signed by Reclaim Protocol (${new URL(result.issuer).host})`);
  out.paragraph(`Reclaim Protocol signed the result of this verification, including the complete proofs below, with its result key. The signed result is attached to this PDF as ${RESULT_ATTACHMENT}. Each proof also carries its attestors’ signatures. The signature covers the result and proofs, not this PDF’s bytes: compare the verified values with the letter.`);
  out.label('ISSUER');
  out.text(result.issuer, { font: mono, size: 8, code: true });
  if (result.keyId) {
    out.label('SIGNING KEY (PUBLISHED AT ' + `${result.issuer}/.well-known/jwks.json`.toUpperCase() + ')');
    out.text(result.keyId, { font: mono, size: 8, code: true });
  }
  out.label('VERIFICATION SESSION');
  out.text(result.sessionId, { font: mono, size: 8, code: true });
  out.label('SIGNED RESULT · SHA-256');
  out.text(resultHash, { font: mono, size: 8, code: true });
  out.y -= 10;
  out.subheading('Check it yourself');
  out.paragraph(`Upload this PDF at ${options.verifyUrl}, or verify the attached ${RESULT_ATTACHMENT} with the official npm package @reclaimprotocol/client: reclaim.results.receive(signedResult) checks Reclaim’s signature against its published keys, the session binding, and every proof.`);
  out.subheading('Proofs');
  out.json(result.proofs);

  const pages = doc.getPages();
  pages.forEach((page, index) => {
    page.drawLine({ start: { x: MARGIN, y: 42 }, end: { x: WIDTH - MARGIN, y: 42 }, color: LINE, thickness: 0.5 });
    page.drawText('Reclaim Protocol | Verified reference letter', { x: MARGIN, y: 27, font: regular, size: 7, color: MUTED });
    page.drawText(`${index + 1} / ${pages.length}`, { x: WIDTH - MARGIN - 34, y: 27, font: regular, size: 7, color: MUTED });
  });
  return doc.save();
}

/** Returns the signed result attached to a letter, or null when it has none. */
/** Limits for reading an uploaded PDF. A letter has about a dozen streams; the largest
 *  (a font) decodes to about 250 KB, and the signed result to a few KB. */
const MAX_UPLOAD_STREAMS = 64;
const MAX_DECODED_STREAM_BYTES = 4 * 1024 * 1024;
const MAX_DECODED_UPLOAD_BYTES = 16 * 1024 * 1024;
const MAX_RESULT_BYTES = 1024 * 1024;

/** An uploaded PDF that would take more decoding than a letter ever needs. */
export class PdfTooComplexError extends Error {
  constructor() {
    super('pdf-too-complex');
  }
}

let decodeCapped = false;

/** What one upload has left to decode, and how far each of its streams has grown. */
const uploadDecodeBudget = new AsyncLocalStorage<{ left: number; grown: WeakMap<object, number>; exceeded: boolean }>();

/** pdf-lib inflates object, xref and attachment streams in full, so a small upload can
 *  expand to gigabytes. Every decoder grows its buffer through DecodeStream.ensureBuffer,
 *  so wrapping that bounds them all: within an upload, each stream may reach 4 MB and all
 *  of them together 16 MB. Outside an upload (rendering a letter) nothing is limited. */
function capDecodedStreams() {
  if (decodeCapped) return;
  let proto: { ensureBuffer?: (requested: number) => Uint8Array } | null = Object.getPrototypeOf(decodePDFRawStream(PDFContext.create().flateStream(new Uint8Array(0))));
  while (proto && !Object.prototype.hasOwnProperty.call(proto, 'ensureBuffer')) proto = Object.getPrototypeOf(proto);
  const ensureBuffer = proto?.ensureBuffer;
  if (!proto || !ensureBuffer) throw new Error('pdf-lib no longer exposes DecodeStream.ensureBuffer; update the decode cap.');
  proto.ensureBuffer = function (this: object, requested: number) {
    const budget = uploadDecodeBudget.getStore();
    if (budget) {
      const grown = budget.grown.get(this) ?? 0;
      if (requested > grown) {
        budget.left -= requested - grown;
        budget.grown.set(this, requested);
      }
      // pdf-lib catches errors while parsing objects and moves on, so the flag is what
      // rejects the upload; the throw only stops this stream from growing further.
      if (requested > MAX_DECODED_STREAM_BYTES || budget.left < 0) {
        budget.exceeded = true;
        throw new PdfTooComplexError();
      }
    }
    return ensureBuffer.call(this, requested);
  };
  decodeCapped = true;
}

/** Reads the signed result attached to an uploaded letter, or null when there is none.
 *  Throws PdfTooComplexError when the PDF needs more decoding than a letter does. */
export async function readEmbeddedResult(bytes: Uint8Array): Promise<string | null> {
  capDecodedStreams();
  const budget = { left: MAX_DECODED_UPLOAD_BYTES, grown: new WeakMap<object, number>(), exceeded: false };
  const result = await uploadDecodeBudget.run(budget, () => readAttachedResult(bytes).catch(error => {
    if (budget.exceeded) return null;
    throw error;
  }));
  if (budget.exceeded) throw new PdfTooComplexError();
  return result;
}

async function readAttachedResult(bytes: Uint8Array): Promise<string | null> {
  // Each stream needs a literal `endstream`, so this bounds how many pdf-lib could decode.
  if (Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1').split('endstream').length - 1 > MAX_UPLOAD_STREAMS) throw new PdfTooComplexError();
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  } catch (error) {
    if (error instanceof PdfTooComplexError) throw error;
    return null;
  }
  const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const tree = names?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (!tree) return null;
  return findAttachment(doc, tree, 0);
}

function findAttachment(doc: PDFDocument, node: PDFDict, depth: number): string | null {
  if (depth > 8) return null;
  const entries = node.lookupMaybe(PDFName.of('Names'), PDFArray);
  for (let index = 0; entries && index + 1 < entries.size(); index += 2) {
    const key = entries.lookup(index);
    const name = key instanceof PDFString || key instanceof PDFHexString ? key.decodeText() : '';
    if (name !== RESULT_ATTACHMENT) continue;
    const spec = entries.lookup(index + 1, PDFDict);
    const stream = spec.lookupMaybe(PDFName.of('EF'), PDFDict)?.lookup(PDFName.of('F'));
    if (!(stream instanceof PDFRawStream)) return null;
    const decoded = decodePDFRawStream(stream).decode();
    if (decoded.length > MAX_RESULT_BYTES) throw new PdfTooComplexError();
    return new TextDecoder().decode(decoded);
  }
  const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
  for (let index = 0; kids && index < kids.size(); index++) {
    const kid: PDFObject | undefined = kids.lookup(index);
    if (kid instanceof PDFDict) {
      const found = findAttachment(doc, kid, depth + 1);
      if (found) return found;
    }
  }
  return null;
}
