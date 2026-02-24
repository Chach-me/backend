import { Module } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { SignalingGateway } from './signaling.gateway';

@Module({
  providers: [RoomsService, SignalingGateway],
})
export class SignalingModule {}
