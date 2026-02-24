import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import { RoomsService } from './rooms.service';
import {
  SignalingEvents,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type RoomLeavePayload,
  type HeartbeatPayload,
  type ChatMessagePayload,
  type SignalingOfferPayload,
  type SignalingAnswerPayload,
  type SignalingIcePayload,
  type RoomJoinedPayload,
  type ParticipantJoinedPayload,
  type ParticipantLeftPayload,
  type RoomClosedPayload,
  type SignalingOfferToTargetPayload,
  type SignalingAnswerToTargetPayload,
  type SignalingIceToTargetPayload,
} from './interfaces';

const HEARTBEAT_CHECK_INTERVAL_MS = 5_000;

@WebSocketGateway({
  cors: { origin: '*' },
  path: '/ws',
})
export class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  public server!: Server;

  private heartbeatCheckInterval: ReturnType<typeof setInterval> | null = null;

  public constructor(private readonly roomsService: RoomsService) {}

  public handleConnection(_client: { id: string }) {}

  public handleDisconnect(client: { id: string }) {
    const roomId = this.roomsService.getRoomIdByParticipant(client.id);
    if (!roomId) return;
    const { roomDeleted } = this.roomsService.leaveRoom(roomId, client.id);
    const room = this.roomsService.getRoom(roomId);
    const participants = room?.participants;
    if (roomDeleted) {
      this.server.emit(SignalingEvents.ROOM_CLOSED, { roomId } satisfies RoomClosedPayload);
    } else if (participants) {
      for (const p of participants.values()) {
        this.server.to(p.socketId).emit(SignalingEvents.PARTICIPANT_LEFT, {
          roomId,
          participantId: client.id,
        } satisfies ParticipantLeftPayload);
      }
    }
  }

  @SubscribeMessage(SignalingEvents.ROOM_CREATE)
  public handleRoomCreate(
    client: { id: string },
    payload: RoomCreatePayload,
  ): RoomJoinedPayload | { error: string } {
    try {
      const participant = this.roomsService.createRoom(
        payload.roomId,
        client.id,
      );
      const room = this.roomsService.getRoom(payload.roomId)!;
      const participantsList = Array.from(room.participants.values()).map((p) => ({
        id: p.id,
        userId: p.userId,
      }));
      return {
        roomId: payload.roomId,
        participantId: participant.id,
        participants: participantsList,
        messages: room.messages,
      } satisfies RoomJoinedPayload;
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Failed to create room' };
    }
  }

  @SubscribeMessage(SignalingEvents.ROOM_JOIN)
  public handleRoomJoin(
    client: { id: string },
    payload: RoomJoinPayload,
  ): RoomJoinedPayload | { error: string } {
    try {
      const participant = this.roomsService.joinRoom(
        payload.roomId,
        client.id,
      );
      const room = this.roomsService.getRoom(payload.roomId)!;
      const participantsList = Array.from(room.participants.values()).map((p) => ({
        id: p.id,
        userId: p.userId,
      }));
      for (const p of room.participants.values()) {
        if (p.socketId === client.id) continue;
        this.server.to(p.socketId).emit(SignalingEvents.PARTICIPANT_JOINED, {
          roomId: payload.roomId,
          participantId: participant.id,
          userId: participant.userId,
        } satisfies ParticipantJoinedPayload);
      }
      return {
        roomId: payload.roomId,
        participantId: participant.id,
        participants: participantsList,
        messages: room.messages,
      } satisfies RoomJoinedPayload;
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Failed to join room' };
    }
  }

  @SubscribeMessage(SignalingEvents.ROOM_LEAVE)
  public handleRoomLeave(client: { id: string }, payload: RoomLeavePayload): void {
    const participantId = client.id;
    const roomId = payload.roomId || this.roomsService.getRoomIdByParticipant(participantId);
    if (!roomId) return;
    const room = this.roomsService.getRoom(roomId);
    const socketIdsInRoom = room
      ? Array.from(room.participants.values()).map((p) => p.socketId)
      : [];
    const { roomDeleted } = this.roomsService.leaveRoom(roomId, participantId);
    if (roomDeleted) {
      for (const sid of socketIdsInRoom) {
        this.server.to(sid).emit(SignalingEvents.ROOM_CLOSED, {
          roomId,
        } satisfies RoomClosedPayload);
      }
    } else {
      for (const sid of socketIdsInRoom) {
        if (sid === client.id) continue;
        this.server.to(sid).emit(SignalingEvents.PARTICIPANT_LEFT, {
          roomId,
          participantId,
        } satisfies ParticipantLeftPayload);
      }
    }
  }

  @SubscribeMessage(SignalingEvents.HEARTBEAT)
  public handleHeartbeat(client: { id: string }, payload: HeartbeatPayload): { ok: boolean } {
    const roomId = payload.roomId || this.roomsService.getRoomIdByParticipant(client.id);
    if (!roomId) return { ok: false };
    const ok = this.roomsService.heartbeat(roomId, client.id);
    return { ok };
  }

  @SubscribeMessage(SignalingEvents.CHAT_MESSAGE)
  public handleChatMessage(client: { id: string }, payload: ChatMessagePayload): void {
    const roomId = payload.roomId ?? this.roomsService.getRoomIdByParticipant(client.id);
    if (!roomId) return;
    const participant = this.roomsService.getParticipant(client.id);
    if (!participant) return;
    const text = payload.text?.trim();
    if (!text) return;
    const msg = this.roomsService.addMessage(roomId, text, participant.userId);
    if (!msg) return;
    const room = this.roomsService.getRoom(roomId);
    if (!room) return;
    for (const p of room.participants.values()) {
      this.server.to(p.socketId).emit(SignalingEvents.CHAT_MESSAGE_SENT, {
        roomId,
        text: msg.text,
        created_at: msg.created_at,
        created_by: msg.created_by,
      });
    }
  }

  @SubscribeMessage(SignalingEvents.SIGNALING_OFFER)
  public handleSignalingOffer(
    client: { id: string },
    payload: SignalingOfferPayload,
  ): void {
    const target = this.roomsService.getParticipant(payload.targetParticipantId);
    if (!target) return;
    this.server.to(target.socketId).emit(SignalingEvents.SIGNALING_OFFER_TO_TARGET, {
      fromParticipantId: client.id,
      sdp: payload.sdp,
      channel: payload.channel,
    } satisfies SignalingOfferToTargetPayload);
  }

  @SubscribeMessage(SignalingEvents.SIGNALING_ANSWER)
  public handleSignalingAnswer(
    client: { id: string },
    payload: SignalingAnswerPayload,
  ): void {
    const target = this.roomsService.getParticipant(payload.targetParticipantId);
    if (!target) return;
    this.server.to(target.socketId).emit(SignalingEvents.SIGNALING_ANSWER_TO_TARGET, {
      fromParticipantId: client.id,
      sdp: payload.sdp,
      channel: payload.channel,
    } satisfies SignalingAnswerToTargetPayload);
  }

  @SubscribeMessage(SignalingEvents.SIGNALING_ICE)
  public handleSignalingIce(client: { id: string }, payload: SignalingIcePayload): void {
    const target = this.roomsService.getParticipant(payload.targetParticipantId);
    if (!target) return;
    this.server.to(target.socketId).emit(SignalingEvents.SIGNALING_ICE_TO_TARGET, {
      fromParticipantId: client.id,
      candidate: payload.candidate,
      channel: payload.channel,
    } satisfies SignalingIceToTargetPayload);
  }

  public onModuleInit(): void {
    this.heartbeatCheckInterval = setInterval(() => {
      const stale = this.roomsService.collectStaleParticipantIds();
      for (const { roomId, participantId } of stale) {
        const room = this.roomsService.getRoom(roomId);
        const socketIdsInRoom = room
          ? Array.from(room.participants.values()).map((p) => p.socketId)
          : [];
        const staleParticipant = this.roomsService.getParticipant(participantId);
        const { roomDeleted } = this.roomsService.leaveRoom(roomId, participantId);
        if (roomDeleted) {
          for (const sid of socketIdsInRoom) {
            this.server.to(sid).emit(SignalingEvents.ROOM_CLOSED, {
              roomId,
            } satisfies RoomClosedPayload);
          }
          if (staleParticipant) {
            this.server.to(staleParticipant.socketId).emit(SignalingEvents.ROOM_CLOSED, {
              roomId,
            } satisfies RoomClosedPayload);
          }
        } else {
          for (const sid of socketIdsInRoom) {
            this.server.to(sid).emit(SignalingEvents.PARTICIPANT_LEFT, {
              roomId,
              participantId,
            } satisfies ParticipantLeftPayload);
          }
          if (staleParticipant) {
            this.server.to(staleParticipant.socketId).emit(SignalingEvents.PARTICIPANT_LEFT, {
              roomId,
              participantId,
            } satisfies ParticipantLeftPayload);
          }
        }
      }
    }, HEARTBEAT_CHECK_INTERVAL_MS);
  }

  public onModuleDestroy(): void {
    if (this.heartbeatCheckInterval) {
      clearInterval(this.heartbeatCheckInterval);
      this.heartbeatCheckInterval = null;
    }
  }
}
