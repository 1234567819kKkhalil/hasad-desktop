import type { Response } from 'express';
import type { ExportFile } from '../../modules/export/export.service.js';

export function sendFile(res: Response, file: ExportFile, inline = false): void {
  res.setHeader('Content-Type', file.mime);
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.end(file.buffer);
}
