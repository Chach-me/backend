import { Module } from '@nestjs/common';
import { SignalingModule } from './signaling/signaling.module';
import { RoomLinkModule } from './room-link/room-link.module';

@Module({
  imports: [SignalingModule, RoomLinkModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
