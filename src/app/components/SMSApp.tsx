import React, { useState, useEffect, useRef } from "react";
import { 
  ChevronLeft, 
  Send, 
  Video, 
  Info,
  Image as ImageIcon,
  Camera,
  Mic,
  Plus,
  X,
  Trash2,
  Edit2,
  Copy
} from "lucide-react";
import { motion, AnimatePresence, useAnimation, PanInfo } from "motion/react";
import { cn } from "@/lib/utils";
import { Message, Persona, UserMask, ChatSession } from "./types";
import { callAI } from "./ChatAppHelper";
import { INITIAL_USER_MASKS, INITIAL_PERSONAS } from "./data";
import { safeJsonParse } from "./safeStorage";
import { dualSave, dualRemove } from "./dbStorage";
import TextareaAutosize from 'react-textarea-autosize';

interface SMSAppProps {
    onBack: () => void;
    isFullScreen: boolean;
}

// Swipeable Item Component
const SwipeableSessionItem = ({ 
    item, 
    onClick, 
    onDelete 
}: { 
    item: { sessionId: string; persona: Persona; session?: ChatSession; lastMsg: Message | undefined; msgs: Message[] };
    onClick: () => void;
    onDelete: () => void;
}) => {
    const controls = useAnimation();
    const [isOpen, setIsOpen] = useState(false);

    const handleDragEnd = async (event: any, info: PanInfo) => {
        const offset = info.offset.x;
        const velocity = info.velocity.x;

        if (offset < -60 || (offset < -20 && velocity < -200)) {
            await controls.start({ x: -80 });
            setIsOpen(true);
        } else {
            await controls.start({ x: 0 });
            setIsOpen(false);
        }
    };

    const handleItemClick = () => {
        if (isOpen) {
            controls.start({ x: 0 });
            setIsOpen(false);
        } else {
            onClick();
        }
    };

    const p = item.persona;
    const s = item.session;
    // Check block status on session if available, otherwise fallback to persona (legacy) or default false
    const isBlocked = s ? (s.isBlockedByChar || s.isBlockedByMe) : (p.isBlockedByChar || p.isBlockedByMe);

    return (
        <div className="relative overflow-hidden bg-white border-b border-gray-100 last:border-0 select-none">
             {/* Delete Button Background */}
            <div className="absolute right-0 top-0 bottom-0 w-[80px] bg-red-500 flex items-center justify-center cursor-pointer" onClick={(e) => {
                e.stopPropagation();
                onDelete();
            }}>
                <Trash2 className="text-white" size={24} />
            </div>
            
            <motion.div 
                drag="x"
                dragConstraints={{ left: -80, right: 0 }}
                onDragEnd={handleDragEnd}
                animate={controls}
                className="bg-white relative z-10 w-full"
                onClick={handleItemClick}
                whileTap={{ cursor: "grabbing" }}
            >
                <div className="flex items-center gap-3 px-4 py-3 active:bg-gray-100 transition-colors">
                    <div className="relative flex-shrink-0">
                        <img src={p.avatar} className="w-12 h-12 rounded-full object-cover bg-gray-200" alt={p.name} />
                        {isBlocked && (
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center border-2 border-white">
                                <span className="text-white text-[10px] font-bold">!</span>
                            </div>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline mb-0.5">
                            <span className="font-semibold text-[16px] text-gray-900 truncate">
                                {p.remark || p.name}
                            </span>
                        </div>
                        <div className="flex justify-between items-center">
                            <p className="text-[15px] text-gray-500 truncate pr-4 leading-snug">
                                {item.lastMsg ? item.lastMsg.text : "No messages"}
                            </p>
                        </div>
                    </div>
                    <div className="text-gray-300 flex-shrink-0">
                        <ChevronLeft size={20} className="rotate-180" />
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export const SMSApp: React.FC<SMSAppProps> = ({ onBack, isFullScreen }) => {
    const [personas, setPersonas] = useState<Persona[]>(() => {
        return safeJsonParse(localStorage.getItem("chat_personas"), INITIAL_PERSONAS);
    });

    const [userMasks, setUserMasks] = useState<UserMask[]>(() => {
        return safeJsonParse(localStorage.getItem("chat_user_masks"), INITIAL_USER_MASKS);
    });
    
    const [sessions, setSessions] = useState<ChatSession[]>(() => {
        return safeJsonParse(localStorage.getItem("chat_sessions"), [] as ChatSession[]);
    });

    const currentMaskId = localStorage.getItem("chat_current_mask_id") || "main";
    const currentUser = userMasks.find(m => m.id === currentMaskId) || userMasks[0];

    // Conversations keyed by SessionID (msgKey) to ensure memory isolation per chat window
    const [conversations, setConversations] = useState<Record<string, Message[]>>(() => {
        return safeJsonParse(localStorage.getItem("sms_messages_v2"), {} as Record<string, Message[]>);
    });

    const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
    const [inputText, setInputText] = useState("");
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // Editing State
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [activeMessageId, setActiveMessageId] = useState<string | null>(null); // For context menu
    const [translatedMessageIds, setTranslatedMessageIds] = useState<Set<string>>(new Set());

    // Sync to local storage
    useEffect(() => {
        dualSave("sms_messages_v2", conversations);
    }, [conversations]);

    // Update data from local storage periodically
    useEffect(() => {
        const interval = setInterval(() => {
            const savedPersonas = localStorage.getItem("chat_personas");
            if (savedPersonas) setPersonas(safeJsonParse(savedPersonas, INITIAL_PERSONAS));
            
            const savedSessions = localStorage.getItem("chat_sessions");
            if (savedSessions) setSessions(safeJsonParse(savedSessions, [] as ChatSession[]));
        }, 2000);
        return () => clearInterval(interval);
    }, []);

    // Check for auto-open target
    useEffect(() => {
        const targetSession = localStorage.getItem("open_sms_target_session");
        if (targetSession) {
            setSelectedSessionId(targetSession);
            dualRemove("open_sms_target_session");
        }
    }, []);

    const handleSendMessage = async () => {
        if (!inputText.trim() || !selectedSessionId) return;
        
        // Handle Edit
        if (editingMessageId) {
            setConversations(prev => ({
                ...prev,
                [selectedSessionId]: prev[selectedSessionId].map(msg => 
                    msg.id === editingMessageId ? { ...msg, text: inputText } : msg
                )
            }));
            setEditingMessageId(null);
            setInputText("");
            return;
        }

        const session = sessions.find(s => s.id === selectedSessionId);
        let targetPersonaId = session?.personaId;
        
        if (!targetPersonaId && selectedSessionId.includes("_")) {
             const parts = selectedSessionId.split("_");
             targetPersonaId = parts[1];
        }

        const targetPersona = personas.find(p => p.id === targetPersonaId);
        if (!targetPersona) return;

        const newMessage: Message = {
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            text: inputText,
            isMe: true,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            type: "text"
        };

        const updatedMessages = [...(conversations[selectedSessionId] || []), newMessage];
        setConversations(prev => ({
            ...prev,
            [selectedSessionId]: updatedMessages
        }));
        
        // Update Session Timestamp to prevent Background Simulation from triggering
        const allSessions = safeJsonParse(localStorage.getItem("chat_sessions"), [] as any[]);
        const updatedSessions = allSessions.map((s: any) => 
            s.id === selectedSessionId ? { ...s, updatedAt: Date.now() } : s
        );
        dualSave("chat_sessions", updatedSessions);
        setSessions(updatedSessions);
        
        setInputText("");
        
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);

        // Fetch Main Chat History for Context
        const savedChatMessages = localStorage.getItem("chat_messages");
        const allChatMessages = safeJsonParse(savedChatMessages, {} as Record<string, any[]>);
        const mainChatHistory = allChatMessages[selectedSessionId] || [];

        // Fetch Chat Context
        const savedContexts = localStorage.getItem("chat_contexts");
        const allContexts = safeJsonParse(savedContexts, {} as Record<string, any>);
        const chatContext = allContexts[selectedSessionId];
        
        const combinedHistory = [...mainChatHistory, ...updatedMessages];
        
        await callAI(
            combinedHistory,
            targetPersona,
            currentUser,
            (replyText) => {
                try {
                    let cleanReply = replyText;
                    
                    if (replyText.includes("[UNBLOCK]")) {
                        cleanReply = replyText.replace("[UNBLOCK]", "").trim();
                        // Update Session specific block status
                        const updatedSessions = sessions.map(s => {
                            if (s.id === selectedSessionId) {
                                return { ...s, isBlockedByChar: false };
                            }
                            return s;
                        });
                        setSessions(updatedSessions);
                        dualSave("chat_sessions", updatedSessions);

                        // BUG FIX: Also clear isBlockedByChar on the persona object.
                        // The block was originally set on persona (ChatApp.tsx), so we must
                        // clear it on persona too — otherwise ChatInterface still shows
                        // "对方已将你拉黑" even after SMS unblock.
                        if (targetPersona) {
                            const updatedPersonas = personas.map(p =>
                                p.id === targetPersona.id ? { ...p, isBlockedByChar: false } : p
                            );
                            setPersonas(updatedPersonas);
                            dualSave("chat_personas", updatedPersonas);
                        }
                    }

                    if (!cleanReply) return;

                    const parts = cleanReply.split("|||");
                    
                    parts.forEach((part, index) => {
                        setTimeout(() => {
                            try {
                                let text = part.trim();
                                let translation = undefined;

                                if (text.includes("<<<TRANSLATION>>>") || text.includes("\n────\n")) {
                                    const split = text.split(/<<<TRANSLATION>>>|\n────\n/);
                                    text = split[0].trim();
                                    translation = (split[1] || "").trim();
                                }

                                const aiMsg: Message = {
                                    id: (Date.now() + index).toString() + "_" + Math.random().toString(36).substring(2, 7),
                                    text: text,
                                    translation: translation,
                                    isMe: false,
                                    time: new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
                                    type: "text"
                                };
                                
                                setConversations(prev => ({
                                    ...prev,
                                    [selectedSessionId]: [...(prev[selectedSessionId] || []), aiMsg]
                                }));
                            } catch (e) {
                                console.error("Error processing AI message part", e);
                            }
                        }, index * 1000 + 500);
                    });
                } catch (err) {
                    console.error("Error in AI success callback", err);
                }
            },
            (err) => {
                console.error("SMS AI Error", err);
            },
            false, 
            chatContext, 
            undefined, 
            undefined, 
            undefined, 
            true 
        );
    };

    const handleDeleteMessage = (msgId: string) => {
        if (!selectedSessionId) return;
        setConversations(prev => ({
            ...prev,
            [selectedSessionId]: prev[selectedSessionId].filter(m => m.id !== msgId)
        }));
        setActiveMessageId(null);
    };

    const handleEditMessage = (msg: Message) => {
        setEditingMessageId(msg.id);
        setInputText(msg.text);
        setActiveMessageId(null);
        inputRef.current?.focus();
    };

    const handleCopyMessage = (text: string) => {
        navigator.clipboard.writeText(text);
        setActiveMessageId(null);
    };

    // New: Handle deleting the entire session from SMS list
    const handleDeleteSession = (sessionId: string) => {
        setConversations(prev => {
            const next = { ...prev };
            delete next[sessionId];
            return next;
        });
    };

    const selectedSession = sessions.find(s => s.id === selectedSessionId) 
        || (selectedSessionId?.includes("_") ? { personaId: selectedSessionId.split("_")[1] } as any : null);
    
    const selectedPersona = selectedSession ? personas.find(p => p.id === selectedSession.personaId) : null;

    // Filter sessions to show in list:
    // 1. Sessions that have SMS history
    // 2. OR active blocked sessions (handled via auto-redirect, so they will appear once message sent)
    const visibleSessions = Object.keys(conversations).map(sessionId => {
        const msgs = conversations[sessionId];
        let session = sessions.find(s => s.id === sessionId);
        let personaId = session?.personaId;
        
        if (!session && sessionId.includes("_")) {
             personaId = sessionId.split("_")[1];
        }
        
        const persona = personas.find(p => p.id === personaId);
        
        return {
            sessionId,
            persona,
            session,
            lastMsg: msgs[msgs.length - 1],
            msgs
        };
    })
    .filter(item => {
        // Mask Isolation: Only show sessions belonging to current mask
        const parts = item.sessionId.split("_");
        if (parts.length > 1) {
            // Format: maskId_personaId
            return parts[0] === currentMaskId;
        } else {
            // Format: personaId (legacy, assumes main mask)
            return currentMaskId === "main";
        }
    })
    .filter(item => item.persona && !item.persona.isStranger) // Added !isStranger filtering
    .sort((a, b) => (b.lastMsg?.id || "0").localeCompare(a.lastMsg?.id || "0"));

    return (
        <div className="w-full h-full bg-white flex flex-col overflow-hidden text-gray-900 font-sans relative">
            <AnimatePresence mode="wait">
                {!selectedSessionId ? (
                    // List View
                    <motion.div 
                        key="list"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="flex-1 flex flex-col"
                    >
                        {/* Header */}
                        <div className="h-14 px-4 pb-2 flex justify-between items-center bg-white/80 backdrop-blur-md sticky top-0 z-10 border-b border-gray-200">
                            <button onClick={onBack} className="text-blue-500 flex items-center gap-1 font-medium text-[17px]">
                                <ChevronLeft size={24} />
                                <span className="-ml-1">Home</span>
                            </button>
                            <span className="font-semibold text-[17px]">Messages</span>
                            <button onClick={() => setIsPickerOpen(true)} className="text-blue-500">
                                <Plus size={24} />
                            </button>
                        </div>
                        
                        {/* List */}
                        <div className="flex-1 overflow-y-auto">
                            {visibleSessions.length === 0 && (
                                <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                                    <p>No messages</p>
                                    <p className="text-sm">Tap + to start a conversation</p>
                                </div>
                            )}
                            {visibleSessions.map(item => (
                                <SwipeableSessionItem 
                                    key={item.sessionId}
                                    item={item as any}
                                    onClick={() => setSelectedSessionId(item.sessionId)}
                                    onDelete={() => handleDeleteSession(item.sessionId)}
                                />
                            ))}
                        </div>
                    </motion.div>
                ) : (
                    // Detail View
                    <motion.div 
                        key="detail"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        className="flex-1 flex flex-col bg-white h-full"
                        onClick={() => setActiveMessageId(null)}
                    >
                        {/* Detail Header */}
                        <div className="h-14 px-2 pb-2 flex justify-between items-center bg-white/90 backdrop-blur-xl sticky top-0 z-20 border-b border-gray-200">
                            <button 
                                onClick={() => {
                                    setSelectedSessionId(null);
                                    setEditingMessageId(null);
                                    setInputText("");
                                }}
                                className="flex items-center gap-1 text-blue-500 pl-2 pr-4 py-1 rounded-lg hover:bg-blue-50 transition-colors"
                            >
                                <ChevronLeft size={26} />
                                <span className="text-[17px]">Back</span>
                            </button>
                            
                            <div className="flex flex-col items-center">
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-[15px]">
                                        {selectedPersona?.remark || selectedPersona?.name}
                                    </span>
                                </div>
                                {(selectedSession?.isBlockedByChar || selectedPersona?.isBlockedByChar) && (
                                     <span className="text-[10px] text-red-500 font-medium">Blocked you on WeChat</span>
                                )}
                            </div>

                            <div className="flex items-center gap-4 pr-3">
                                <Video size={24} className="text-blue-500" />
                                <Info size={24} className="text-blue-500" />
                            </div>
                        </div>

                        {/* Messages Area */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white z-0">
                             <div className="text-center py-4">
                                 <span className="text-xs text-gray-400 font-medium bg-gray-100 px-3 py-1 rounded-full">iMessage</span>
                                 <p className="text-xs text-gray-400 mt-2">
                                     To: {selectedPersona?.name}
                                 </p>
                             </div>

                            {(conversations[selectedSessionId] || []).map((msg, idx) => (
                                <div 
                                    key={msg.id} 
                                    className={cn(
                                        "flex flex-col max-w-[75%] relative group",
                                        msg.isMe ? "ml-auto items-end" : "mr-auto items-start"
                                    )}
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        setActiveMessageId(msg.id);
                                    }}
                                >
                                    {(() => {
                                        const textToShow = translatedMessageIds.has(msg.id) 
                                            ? (msg.translation || msg.text) 
                                            : msg.text;
                                        
                                        // Fix: Split by ||| for segmentation (both original and translation)
                                        const parts = textToShow.split("|||");
                                        
                                        return parts.map((part, pIdx) => (
                                            <div 
                                                key={pIdx}
                                                className={cn(
                                                    "px-4 py-2 rounded-2xl text-[17px] leading-snug break-words whitespace-pre-wrap relative cursor-pointer",
                                                    msg.isMe 
                                                        ? "bg-[#007AFF] text-white rounded-tr-sm" 
                                                        : "bg-[#E9E9EB] text-black rounded-tl-sm",
                                                    // Add margin between bubbles if multiple parts
                                                    pIdx > 0 && "mt-2"
                                                )}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (msg.translation) {
                                                        setTranslatedMessageIds(prev => {
                                                            const next = new Set(prev);
                                                            if (next.has(msg.id)) {
                                                                next.delete(msg.id);
                                                            } else {
                                                                next.add(msg.id);
                                                            }
                                                            return next;
                                                        });
                                                    } else {
                                                        if (activeMessageId === msg.id) {
                                                            setActiveMessageId(null);
                                                        } else {
                                                            setActiveMessageId(msg.id);
                                                        }
                                                    }
                                                }}
                                            >
                                                {part.trim()}
                                            </div>
                                        ));
                                    })()}
                                    
                                    <span className="text-[11px] text-gray-400 mt-1 px-1">
                                        {msg.time} {msg.isMe && idx === (conversations[selectedSessionId]?.length || 0) - 1 && "Delivered"}
                                    </span>

                                    {/* Context Menu Bubble */}
                                    <AnimatePresence>
                                        {activeMessageId === msg.id && (
                                            <motion.div 
                                                initial={{ opacity: 0, scale: 0.8, y: 10 }}
                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                exit={{ opacity: 0, scale: 0.8 }}
                                                className={cn(
                                                    "absolute z-30 flex items-center bg-[#1c1c1e] rounded-xl shadow-xl overflow-hidden p-1 gap-1 min-w-[120px]",
                                                    msg.isMe ? "right-0 -top-12" : "left-0 -top-12"
                                                )}
                                                style={{ pointerEvents: 'auto' }}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button 
                                                    onClick={() => handleCopyMessage(msg.text)}
                                                    className="flex flex-col items-center justify-center px-3 py-1 text-white hover:bg-white/20 rounded-lg transition-colors"
                                                >
                                                    <Copy size={16} />
                                                    <span className="text-[10px] mt-0.5">Copy</span>
                                                </button>
                                                {msg.isMe && (
                                                    <>
                                                        <div className="w-[1px] h-6 bg-white/20 mx-0.5" />
                                                        <button 
                                                            onClick={() => handleEditMessage(msg)}
                                                            className="flex flex-col items-center justify-center px-3 py-1 text-white hover:bg-white/20 rounded-lg transition-colors"
                                                        >
                                                            <Edit2 size={16} />
                                                            <span className="text-[10px] mt-0.5">Edit</span>
                                                        </button>
                                                        <div className="w-[1px] h-6 bg-white/20 mx-0.5" />
                                                        <button 
                                                            onClick={() => handleDeleteMessage(msg.id)}
                                                            className="flex flex-col items-center justify-center px-3 py-1 text-red-400 hover:bg-white/20 rounded-lg transition-colors"
                                                        >
                                                            <Trash2 size={16} />
                                                            <span className="text-[10px] mt-0.5">Delete</span>
                                                        </button>
                                                    </>
                                                )}
                                                {!msg.isMe && (
                                                     <button 
                                                        onClick={() => handleDeleteMessage(msg.id)}
                                                        className="flex flex-col items-center justify-center px-3 py-1 text-red-400 hover:bg-white/20 rounded-lg transition-colors"
                                                    >
                                                        <Trash2 size={16} />
                                                        <span className="text-[10px] mt-0.5">Delete</span>
                                                    </button>
                                                )}
                                                <div className="absolute bottom-[-6px] left-1/2 -translate-x-1/2 w-3 h-3 bg-[#1c1c1e] rotate-45" />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            ))}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input Area */}
                        <div className="p-2 bg-white border-t border-gray-200 pb-8 sticky bottom-0 z-20">
                            {editingMessageId && (
                                <div className="px-4 py-2 flex items-center justify-between text-xs text-gray-500 bg-gray-50 border-b border-gray-100 mb-2 rounded-lg">
                                    <span>Editing message...</span>
                                    <button onClick={() => {
                                        setEditingMessageId(null);
                                        setInputText("");
                                    }}>
                                        <X size={14} />
                                    </button>
                                </div>
                            )}
                            <div className="flex items-end gap-3 px-2">
                                <button className="p-2 bg-gray-200 text-gray-500 rounded-full mb-1 flex-shrink-0">
                                    <Camera size={20} className="fill-current" />
                                </button>
                                <button className="p-2 bg-gray-200 text-gray-500 rounded-full mb-1 flex-shrink-0">
                                    <ImageIcon size={20} className="fill-current" />
                                </button>
                                
                                <div className="flex-1 bg-white border border-gray-300 rounded-[20px] px-4 py-1.5 flex items-center focus-within:border-green-500 transition-colors min-h-[36px]">
                                    <TextareaAutosize 
                                        ref={inputRef}
                                        value={inputText}
                                        onChange={(e) => setInputText(e.target.value)}
                                        enterKeyHint="send"
                                        onKeyDown={(e) => {
                                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                handleSendMessage();
                                            }
                                        }}
                                        placeholder="iMessage"
                                        className="w-full bg-transparent outline-none text-[17px] resize-none max-h-32 py-1.5 leading-snug"
                                        maxRows={6}
                                    />
                                    {!inputText && (
                                        <button className="ml-2 text-gray-400 flex-shrink-0">
                                            <Mic size={20} />
                                        </button>
                                    )}
                                </div>
                                
                                {inputText && (
                                    <button 
                                        onClick={handleSendMessage}
                                        className="p-2 bg-[#007AFF] text-white rounded-full mb-1 hover:opacity-90 active:scale-95 transition-all flex-shrink-0 shadow-sm"
                                    >
                                        <Send size={18} fill="currentColor" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Session Picker Modal */}
            <AnimatePresence>
                {isPickerOpen && (
                    <div 
                        key="modal-overlay"
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
                        onClick={() => setIsPickerOpen(false)}
                    >
                        <motion.div 
                            key="modal-content"
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            className="bg-white w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                                <h3 className="font-semibold text-lg">New Message</h3>
                                <button onClick={() => setIsPickerOpen(false)} className="p-1 rounded-full hover:bg-gray-100">
                                    <X size={20} className="text-gray-500" />
                                </button>
                            </div>
                            <div className="p-2 overflow-y-auto flex-1">
                                <p className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                    WeChat Chats
                                </p>
                                {sessions.filter(s => {
                                    const p = personas.find(per => per.id === s.personaId);
                                    
                                    // Mask Isolation
                                    const parts = s.id.split("_");
                                    const sessionMaskId = parts.length > 1 ? parts[0] : "main";
                                    if (sessionMaskId !== currentMaskId) return false;

                                    return p && !p.isStranger;
                                }).map(s => {
                                    const p = personas.find(per => per.id === s.personaId);
                                    if (!p) return null;
                                    
                                    // Use the session ID directly to ensure memory isolation per chat window
                                    const sessionId = s.id;

                                    return (
                                        <div 
                                            key={s.id}
                                            onClick={() => {
                                                setSelectedSessionId(sessionId);
                                                setIsPickerOpen(false);
                                            }}
                                            className="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl cursor-pointer transition-colors"
                                        >
                                            <img src={p.avatar} className="w-10 h-10 rounded-full object-cover bg-gray-200" />
                                            <div className="flex-1 min-w-0">
                                                <div className="font-medium text-gray-900 truncate">
                                                    {p.remark || p.name}
                                                </div>
                                                <div className="text-xs text-gray-500 truncate">
                                                    {s.relationship || p.desc || "Active Session"}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {sessions.filter(s => {
                                    const p = personas.find(per => per.id === s.personaId);
                                    
                                    // Mask Isolation
                                    const parts = s.id.split("_");
                                    const sessionMaskId = parts.length > 1 ? parts[0] : "main";
                                    if (sessionMaskId !== currentMaskId) return false;

                                    return p && !p.isStranger;
                                }).length === 0 && (
                                    <div className="p-8 text-center text-gray-400 text-sm">
                                        No active chats found in WeChat.
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};