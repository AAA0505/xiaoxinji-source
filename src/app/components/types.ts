export interface ChatSession {
    id: string;
    personaId: string;
    maskId: string;
    relationship: string;
    backstory: string;
    createdAt: number;
    updatedAt: number;
    isPinned?: boolean;
    unreadCount?: number;
    isBlockedByMe?: boolean;
    isBlockedByChar?: boolean;
}

export interface Persona {
  id: string;
  name: string;      
  remark?: string;   
  avatar: string;
  desc: string;      
  status?: string;
  customStatus?: string; // Dynamic status (e.g. "Sleeping", "In Class")
  memoryTurns?: number;
  boundWorldBookIds?: string[];
  firstMessage?: string; // Opening line from Tavern card
  scenario?: string;     // Scenario from Tavern card
  additionalScenarios?: string[]; // Multiple optional scenarios
  isStranger?: boolean; // Added via Nearby, not yet a friend
  distance?: string;    // Distance string for nearby people
  city?: string;        // Current city for offline mode distance calculation
  isReadOnly?: boolean; // Cannot be edited
  ownerMaskId?: string; // If set, only visible to this mask
  isStub?: boolean; // Needs AI generation
  isBlockedByMe?: boolean; // Blocked by User
  isBlockedByChar?: boolean; // Blocked by AI
  isMonitoredByChar?: boolean; // AI activated reverse phone monitoring on user
  language?: string; // The primary language of the character (e.g. "English", "Japanese", "Cat", "Alien")
  isGroup?: boolean; // Is this a group chat?
  members?: string[]; // IDs of personas in the group
  boundGroupId?: string; // ID of the group chat this single chat is bound to for shared memory
  boundGroupIds?: string[]; // IDs of multiple group chats bound to this single chat
  boundStickerGroupIds?: string[]; // IDs of sticker groups (categories) bound to this persona
  regexScripts?: RegexScript[]; // Imported SillyTavern regex scripts
  imagePrompt?: string; // NovelAI character appearance prompt for image generation (e.g. "1girl, silver hair, blue eyes, school uniform")
  naiPresetId?: string; // Bound NovelAI prompt preset ID (overrides global settings)
  stickerPrompt?: string; // Sticker-specific prompt (overrides imagePrompt for sticker generation)
  gender?: string; // "male" | "female" | "other"
  charRemarkForUser?: string; // Pet-name / remark the character gave to the user (not user's real name)
  minimaxVoiceId?: string; // MiniMax TTS voice ID for this character
  minimaxPresetId?: string; // Bound MiniMax TTS preset ID (overrides global TTS settings)
  autoDiaryEnabled?: boolean; // Whether to auto-generate diary entries
  autoDiaryTime?: string; // HH:mm - when the character writes diary (default "22:00")
}

export interface MiniMaxTTSPreset {
    id: string;
    name: string;
    voiceId: string;
    model?: string;
    speed?: number;
    vol?: number;
    pitch?: number;
}

export interface RegexScript {
  scriptName: string;
  findRegex: string;
  replaceString: string;
  trimStrings?: string[];
  placement: number[]; // 0=user input, 1=AI output, 2=slash command
  disabled?: boolean;
  substituteRegex?: boolean; // Whether to replace {{char}}/{{user}} in replaceString
}

export interface UserMask {
    id: string;
    nickname: string;
    avatar: string;
    wechatId: string;
    city?: string; // Current city
    region?: string; // Country/region code: "CN" | "TW" | "JP" | "KR" | "US" | "UK" | "HK"
    desc?: string; 
    gender?: string; // "male" | "female" | "other"
    imagePrompt?: string; // NovelAI appearance prompt for the user (e.g. "1boy, brown hair, casual clothes")
}

export interface Message {
  id: string;
  text: string;
  isMe: boolean;
  time: string;
  type?: "text" | "image" | "voice" | "redpacket" | "recalled" | "call" | "sticker" | "system" | "music_invite" | "namecard" | "chatlog";
  duration?: number;
  isTranscribed?: boolean;
  imageUrl?: string;
  imageDescription?: string;
  isCamera?: boolean;
  callType?: "voice" | "video";
  callStatus?: "ended" | "missed" | "cancelled" | "ongoing";
  callDuration?: string;
  redpacketAmount?: number;
  redpacketMessage?: string;
  redpacketStatus?: "pending" | "received" | "returned" | "empty";
  redpacketReceivedTime?: string;
  redpacketCount?: number;
  redpacketRemainAmount?: number;
  redpacketRemainCount?: number;
  redpacketGrabbed?: Record<string, number>; // map of userId/personaId -> amount
  stickerUrl?: string;
  stickerDesc?: string;
  diceResult?: number; // 1-6 dice roll result
  rpsResult?: { user: "rock" | "paper" | "scissors"; ai: "rock" | "paper" | "scissors" }; // Legacy: both choices in one message
  rpsChoice?: "rock" | "paper" | "scissors"; // New: single choice per message (like dice)
  isFavorited?: boolean;
  recalledBy?: "user" | "ai";
  thought?: string; // The inner thought when this message was sent
  favPersonaId?: string;
  favPersonaName?: string;
  favMaskId?: string;
  favMaskName?: string;
  favAvatar?: string;
  isHidden?: boolean;
  isOffline?: boolean;
  offlineSessionId?: string;
  swipes?: string[];
  swipeIndex?: number;
  timeGap?: number; // Time in ms since the previous message/interaction
  originalText?: string; // The original language text for foreign characters
  translation?: string; // The translation (e.g. Chinese) if text is foreign
  senderId?: string; // ID of the sender (if different from session persona, e.g. group chat member)
  isSystem?: boolean;
  isCall?: boolean;
  audioUrl?: string; // MiniMax TTS audio data URL (base64 mp3)
  namecardName?: string; // Name card: the person's name
  namecardId?: string; // Name card: persona ID (if existing) or temp ID
  namecardAvatar?: string; // Name card: avatar URL
  namecardDesc?: string; // Name card: brief description
  chatlogTitle?: string; // Shared chat log: title
  chatlogEntries?: { name: string; text: string }[]; // Shared chat log: entries
}

export interface Moment {
  id: string;
  personaId: string;
  content: string;
  originalContent?: string; // The original language content for foreign characters
  images?: string[];
  imageDescriptions?: string[];
  time: string;
  likes: string[];
  comments: { name: string; content: string }[];
  sessionId?: string; // The chat session ID where this moment was generated (if applicable)
}

export interface Sticker {
  id: string;
  url: string;
  description: string;
  category?: string;
}

export interface WalletTransaction {
    id: string;
    type: 'income' | 'expense' | 'topup';
    amount: number;
    date: string;
    description: string;
    maskId: string;
}

export interface ScheduleItem {
  id: string;
  time: string; // HH:mm
  activity: string;
  isCompleted?: boolean;
}

export interface WorldBookCategory {
    id: string;
    name: string;
}

export interface WorldBookEntry {
    id: string;
    title: string;
    content: string;
    keys: string[];
    categoryId: string;
    isGlobal: boolean;
    enabled?: boolean;
    maskId?: string; // If set, this entry only applies when using this user mask
}

// Forum types
export interface ForumPost {
    id: string;
    authorId: string;       // persona ID or "user" or NPC id
    authorName: string;
    authorAvatar: string;
    content: string;
    images?: string[];
    imageDescriptions?: string[];
    timestamp: number;
    likes: string[];        // array of display names
    comments: ForumComment[];
    tags?: string[];
    isAIGenerated?: boolean;
    maskId: string;         // which user mask this post belongs to
}

export interface ForumComment {
    id: string;
    authorId: string;
    authorName: string;
    authorAvatar: string;
    content: string;
    timestamp: number;
    likes: string[];
    replies?: ForumComment[];
}

export interface FriendRequest {
    id: string;
    fromPersonaId: string;
    fromName: string;
    fromAvatar: string;
    toMaskId: string;
    status: 'pending' | 'accepted' | 'rejected';
    message: string;
    time: number;
}

export interface MindReadData {
    bodyStatus: string;
    affection: number;
    affectionDesc: string;
    innerThought: string;
    deepDesires: string;
    mood: string;           // E.g., "😊 开心"
    hiddenNickname: string; // E.g., "亲爱的"
    impulse: string;        // E.g., "想抱抱你"
    updatedAt: number;
}

export interface Preset {
    id: string;
    name: string;
    content: string;
    enabled: boolean;
}

export interface PresetProfile {
    id: string;
    name: string;
    items: Preset[];
}

export interface DiaryEntry {
    id: string;
    personaId: string;
    content: string;
    mood?: string; // emoji mood indicator e.g. "😊"
    weather?: string; // e.g. "☀️ 晴"
    timestamp: number;
    sessionId?: string;
    userComment?: string; // User's comment/评语 on this diary
    charReply?: string; // Character's reply to the user's comment
}