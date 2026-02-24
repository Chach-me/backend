/**
 * Signaling message interfaces.
 */
export interface Participant {
  id: string;
  userId: string;
  socketId: string;
  lastHeartbeatAt: number;
}

export interface ChatMessage {
  text: string;
  created_at: number;
  created_by: string; // user_name (userId)
}

export interface Room {
  id: string;
  participants: Map<string, Participant>;
  messages: ChatMessage[];
  createdAt: number;
}

// Client -> Server
export interface RoomCreatePayload {
  roomId: string;
}

export interface RoomJoinPayload {
  roomId: string;
}

export interface RoomLeavePayload {
  roomId: string;
}

export interface HeartbeatPayload {
  roomId: string;
}

export type SignalingChannel = 'screen' | 'voice';

export interface SignalingOfferPayload {
  roomId: string;
  targetParticipantId: string;
  sdp: RTCSessionDescriptionInit;
  channel?: SignalingChannel;
}

export interface SignalingAnswerPayload {
  roomId: string;
  targetParticipantId: string;
  sdp: RTCSessionDescriptionInit;
  channel?: SignalingChannel;
}

export interface SignalingIcePayload {
  roomId: string;
  targetParticipantId: string;
  candidate: RTCIceCandidateInit;
  channel?: SignalingChannel;
}

// Server -> Client
export interface RoomJoinedPayload {
  roomId: string;
  participantId: string;
  participants: { id: string; userId: string }[];
  messages: ChatMessage[];
}

// Chat: Client -> Server
export interface ChatMessagePayload {
  roomId?: string;
  text: string;
}

// Chat: Server -> Client (broadcast to room)
export interface ChatMessageSentPayload {
  roomId: string;
  text: string;
  created_at: number;
  created_by: string;
}

export interface ParticipantJoinedPayload {
  roomId: string;
  participantId: string;
  userId: string;
}

export interface ParticipantLeftPayload {
  roomId: string;
  participantId: string;
}

export interface RoomClosedPayload {
  roomId: string;
}

export interface SignalingOfferToTargetPayload {
  fromParticipantId: string;
  sdp: RTCSessionDescriptionInit;
  channel?: SignalingChannel;
}

export interface SignalingAnswerToTargetPayload {
  fromParticipantId: string;
  sdp: RTCSessionDescriptionInit;
  channel?: SignalingChannel;
}

export interface SignalingIceToTargetPayload {
  fromParticipantId: string;
  candidate: RTCIceCandidateInit;
  channel?: SignalingChannel;
}

export const SignalingEvents = {
  // Client -> Server
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  HEARTBEAT: 'heartbeat',
  SIGNALING_OFFER: 'signaling:offer',
  SIGNALING_ANSWER: 'signaling:answer',
  SIGNALING_ICE: 'signaling:ice',
  // Server -> Client
  ROOM_JOINED: 'room:joined',
  PARTICIPANT_JOINED: 'participant:joined',
  PARTICIPANT_LEFT: 'participant:left',
  ROOM_CLOSED: 'room:closed',
  SIGNALING_OFFER_TO_TARGET: 'signaling:offer',
  SIGNALING_ANSWER_TO_TARGET: 'signaling:answer',
  SIGNALING_ICE_TO_TARGET: 'signaling:ice',
  CHAT_MESSAGE: 'chat:message',
  CHAT_MESSAGE_SENT: 'chat:message_sent',
} as const;
