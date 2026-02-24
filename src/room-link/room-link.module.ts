import { Module } from '@nestjs/common';
import { RoomLinkController } from './room-link.controller';
import { RoomLinkService } from './room-link.service';

@Module({
  controllers: [RoomLinkController],
  providers: [RoomLinkService],
  exports: [RoomLinkService],
})
export class RoomLinkModule {}
