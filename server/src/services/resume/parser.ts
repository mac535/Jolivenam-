import fs from 'fs';
import { logger } from '../../utils/logger.js';

export async function parseResume(filePath: string, mimeType: string): Promise<string> {
  logger.info(`Parsing resume: ${filePath} (${mimeType})`);

  if (mimeType === 'application/pdf') {
    return parsePdf(filePath);
  } else if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mimeType === 'application/msword'
  ) {
    return parseDocx(filePath);
  }

  throw new Error(`Unsupported file type: ${mimeType}`);
}

async function parsePdf(filePath: string): Promise<string> {
  // Dynamic import for pdf-parse (CommonJS module)
  const pdfParse = (await import('pdf-parse')).default;
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);
  return cleanText(data.text);
}

async function parseDocx(filePath: string): Promise<string> {
  const mammoth = await import('mammoth');
  const buffer = fs.readFileSync(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return cleanText(result.value);
}

function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/ {2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
