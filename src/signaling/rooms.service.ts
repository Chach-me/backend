import { Injectable } from '@nestjs/common';
import type { Room, Participant, ChatMessage } from './interfaces';

const HEARTBEAT_TIMEOUT_MS = 30_000;
const HEARTBEAT_CHECK_INTERVAL_MS = 5_000;

const COLORS = [
  'Pink', 'Blue', 'Green', 'Red', 'Gold',
  'Silver', 'Coral', 'Mint', 'Peach', 'Navy',
];
const ANIMALS = [
  'Llama', 'Fox', 'Bear', 'Wolf', 'Hawk',
  'Lynx', 'Seal', 'Crow', 'Mole', 'Puma',
];

@Injectable()
export class RoomsService {
  private readonly rooms = new Map<string, Room>();
  private readonly participantToRoom = new Map<string, string>();
  private readonly participantById = new Map<string, Participant>();
  private heartbeatCheckInterval: ReturnType<typeof setInterval> | null = null;

  public constructor() {
    this.startHeartbeatCheck();
  }

  /** Picks a display name (Color+Animal) not used in the room. */
  private generateUniqueDisplayName(room: Room): string {
    const used = new Set([...room.participants.values()].map((p) => p.userId));
    for (let n = 0; n < 200; n++) {
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
      const base = `${color}${animal}`;
      const name = n === 0 ? base : `${base}${n}`;
      if (!used.has(name)) return name;
    }
    return `Guest${Date.now().toString(36)}`;
  }

  public createRoom(roomId: string, socketId: string): Participant {
    if (this.rooms.has(roomId)) {
      throw new Error(`Room ${roomId} already exists`);
    }
    const participantId = this.makeParticipantId(socketId);
    const emptyRoom: Room = {
      id: roomId,
      participants: new Map(),
      messages: [],
      createdAt: Date.now(),
    };
    const userId = this.generateUniqueDisplayName(emptyRoom);
    const participant: Participant = {
      id: participantId,
      userId,
      socketId,
      lastHeartbeatAt: Date.now(),
    };
    const room: Room = {
      id: roomId,
      participants: new Map([[participantId, participant]]),
      messages: [],
      createdAt: emptyRoom.createdAt,
    };
    this.rooms.set(roomId, room);
    this.participantToRoom.set(participantId, roomId);
    this.participantById.set(participantId, participant);
    return participant;
  }

  public joinRoom(roomId: string, socketId: string): Participant {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error(`Room ${roomId} not found`);
    }
    const participantId = this.makeParticipantId(socketId);
    if (room.participants.has(participantId)) {
      return room.participants.get(participantId)!;
    }
    const userId = this.generateUniqueDisplayName(room);
    const participant: Participant = {
      id: participantId,
      userId,
      socketId,
      lastHeartbeatAt: Date.now(),
    };
    room.participants.set(participantId, participant);
    this.participantToRoom.set(participantId, roomId);
    this.participantById.set(participantId, participant);
    return participant;
  }

  public leaveRoom(roomId: string, participantId: string): { roomDeleted: boolean } {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { roomDeleted: false };
    }
    room.participants.delete(participantId);
    this.participantToRoom.delete(participantId);
    this.participantById.delete(participantId);

    if (room.participants.size === 0) {
      this.rooms.delete(roomId);
      return { roomDeleted: true };
    }
    return { roomDeleted: false };
  }

  public heartbeat(roomId: string, participantId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const p = room.participants.get(participantId);
    if (!p) return false;
    p.lastHeartbeatAt = Date.now();
    return true;
  }

  public getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  public getParticipant(participantId: string): Participant | undefined {
    return this.participantById.get(participantId);
  }

  public getRoomIdByParticipant(participantId: string): string | undefined {
    return this.participantToRoom.get(participantId);
  }

  public addMessage(roomId: string, text: string, created_by: string): ChatMessage | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const msg: ChatMessage = {
      text: text.trim(),
      created_at: Date.now(),
      created_by,
    };
    room.messages.push(msg);
    return msg;
  }

  public collectStaleParticipantIds(): Array<{ roomId: string; participantId: string }> {
    const now = Date.now();
    const stale: Array<{ roomId: string; participantId: string }> = [];
    for (const [participantId, roomId] of this.participantToRoom) {
      const p = this.participantById.get(participantId);
      if (!p) continue;
      if (now - p.lastHeartbeatAt > HEARTBEAT_TIMEOUT_MS) {
        stale.push({ roomId, participantId });
      }
    }
    return stale;
  }

  private makeParticipantId(socketId: string): string {
    return socketId;
  }

  private startHeartbeatCheck(): void {
    if (this.heartbeatCheckInterval) return;
    this.heartbeatCheckInterval = setInterval(() => {
      const stale = this.collectStaleParticipantIds();
      for (const { roomId, participantId } of stale) {
        this.leaveRoom(roomId, participantId);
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
