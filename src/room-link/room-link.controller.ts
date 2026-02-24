import { Controller, Get, Param } from '@nestjs/common';
import { RoomLinkService } from './room-link.service';

@Controller('room-link')
export class RoomLinkController {
  public constructor(private readonly roomLinkService: RoomLinkService) {}

  /**
   * Returns a shareable link for the given room id.
   * GET /room-link/:roomId -> { link: string, roomId: string }
   */
  @Get(':roomId')
  public getLink(@Param('roomId') roomId: string) {
    return this.roomLinkService.generateLink(roomId);
  }
}
