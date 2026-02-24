import { Injectable } from '@nestjs/common';
import type { RoomLinkResult } from './room-link.interface';

@Injectable()
export class RoomLinkService {
  public generateLink(roomId: string): RoomLinkResult {
    const base = (process.env['APP_BASE_URL'] ?? 'http://localhost:5173').replace(/\/$/, '');
    return { link: `${base}/room/${encodeURIComponent(roomId)}`, roomId };
  }
}
