import React, { useState, useRef, useEffect } from "react";
import {
    ChevronLeft,
    ChevronDown,
    Plus,
    Trash2,
    Camera,
    Link as LinkIcon,
    User,
    QrCode,
    MessageCircle,
    Check,
    FileText,
    X,
    Lock,
    MapPin,
    Image as ImageIcon,
    Book,
    Globe,
    Volume2,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Persona, WorldBookEntry } from "./types";
import { MINIMAX_VOICE_PRESETS, isMiniMaxTTSEnabled } from "./minimaxTTS";
import { REGION_OPTIONS } from "./holidays";
import MD5 from "crypto-js/md5";
import { compressImageFile, compressImageUrl } from "./imageUtils";
import { dualSave, dualLoadSync } from "./dbStorage";
import { toast } from "sonner";

const PREDEFINED_LANGUAGES = ["中文", "English", "French", "Japanese", "Korean"];

const SALT = "XIAOXINJI_2026";

const getDeviceId = () => {
    let id = localStorage.getItem("device_id");
    if (!id) {
        // Generate a random simple ID: XXXX-XXXX
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let part1 = "";
        let part2 = "";
        for(let i=0; i<4; i++) part1 += chars.charAt(Math.floor(Math.random() * chars.length));
        for(let i=0; i<4; i++) part2 += chars.charAt(Math.floor(Math.random() * chars.length));
        id = `${part1}-${part2}`;
        dualSave("device_id", id);
    }
    return id;
};

const UnlockModal: React.FC<{ onClose: () => void; onUnlock: () => void }> = ({ onClose, onUnlock }) => {
    const [input, setInput] = useState("");
    const [error, setError] = useState("");
    const deviceId = getDeviceId();

    const handleVerify = () => {
        // Calculate expected key
        const raw = deviceId + SALT;
        const hash = MD5(raw).toString();
        const expectedKey = hash.substring(0, 8).toUpperCase();
        // Allow with or without dash
        const cleanInput = input.trim().toUpperCase().replace(/-/g, "");
        
        if (cleanInput === expectedKey) {
            dualSave("feature_tavern_import_unlocked", "true");
            onUnlock();
            onClose();
            toast.success("功能已解锁");
        } else {
            setError("激活码错误");
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white w-full max-w-xs rounded-2xl p-6 shadow-2xl"
            >
                <div className="flex flex-col items-center mb-6">
                    <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mb-4 text-purple-600">
                        <Lock size={24} />
                    </div>
                    <h3 className="text-lg font-bold text-gray-900">功能锁定</h3>
                    <p className="text-sm text-gray-500 text-center mt-2">
                        {"\u201C"}导入酒馆卡{"\u201D"}为隐藏功能<br/>需要激活码才能开启
                    </p>
                </div>

                <div className="bg-gray-50 rounded-xl p-4 mb-4 border border-gray-100">
                    <span className="text-xs text-gray-400 block mb-1">您的设备码</span>
                    <div className="flex items-center justify-between">
                        <span className="font-mono text-lg font-bold text-gray-800 tracking-wider">{deviceId}</span>
                        <button 
                            onClick={() => {
                                navigator.clipboard.writeText(deviceId);
                                toast.success("已复制");
                            }}
                            className="text-xs bg-white border border-gray-200 px-2 py-1 rounded text-gray-600 active:scale-95 transition-transform"
                        >
                            复制
                        </button>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-2">请将此码发送给管理员获取激活码</p>
                </div>

                <div className="space-y-4">
                    <div>
                        <input 
                            type="text" 
                            value={input}
                            onChange={(e) => {
                                setInput(e.target.value.toUpperCase());
                                setError("");
                            }}
                            placeholder="输入激活码"
                            className={cn(
                                "w-full bg-gray-100 border-2 rounded-xl px-4 py-3 text-center font-mono font-bold tracking-widest outline-none transition-colors",
                                error ? "border-red-400 bg-red-50 text-red-600" : "border-transparent focus:border-purple-500 focus:bg-white"
                            )}
                        />
                        {error && <p className="text-xs text-red-500 text-center mt-2">{error}</p>}
                    </div>

                    <div className="flex gap-3">
                        <button 
                            onClick={onClose}
                            className="flex-1 py-3 text-gray-500 font-medium hover:bg-gray-50 rounded-xl transition-colors"
                        >
                            取消
                        </button>
                        <button 
                            onClick={handleVerify}
                            className="flex-1 py-3 bg-purple-600 text-white font-bold rounded-xl shadow-lg shadow-purple-200 active:scale-95 transition-transform"
                        >
                            解锁
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

const LANGUAGE_OPTIONS = [
    { label: "中文 ", value: "中文" },
    { label: "英文 ", value: "English" },
    { label: "法语 ", value: "French" },
    { label: "日语 ", value: "Japanese" },
    { label: "韩语 ", value: "Korean" },
    { label: "自定义", value: "custom" }
];

export const ProfileEditor: React.FC<{ 
  initialData?: { name: string, avatar: string, remark?: string, desc?: string, wechatId?: string, city?: string, region?: string, memoryTurns?: number, boundWorldBookIds?: string[], firstMessage?: string, scenario?: string, additionalScenarios?: string[], gender?: string, language?: string, imagePrompt?: string, regexScripts?: any[], minimaxVoiceId?: string };
  isMask?: boolean;
  onBack: () => void; 
  onSave: (data: any) => void;
  onSwitch?: () => void;
  onDelete?: () => void;
  currentMaskId?: string;
  worldBookEntries?: WorldBookEntry[];
  worldBookCategories?: { id: string, name: string }[];
  isReadOnly?: boolean;
  hideSystemSettings?: boolean;
}> = ({ initialData, isMask, onBack, onSave, onSwitch, onDelete, worldBookEntries = [], worldBookCategories = [], isReadOnly = false, hideSystemSettings = false }) => {
    const [name, setName] = useState(initialData?.name || "");
    const [remark, setRemark] = useState(initialData?.remark || "");
    const [desc, setDesc] = useState(initialData?.desc || "");
    const [wechatId, setWechatId] = useState(initialData?.wechatId || "");
    const [city, setCity] = useState(initialData?.city || "");
    const [region, setRegion] = useState(initialData?.region || "CN");
    const [gender, setGender] = useState(initialData?.gender || ""); 
    const [language, setLanguage] = useState(initialData?.language || "");
    const [avatarUrl, setAvatarUrl] = useState(initialData?.avatar || "");
    const [memoryTurns, setMemoryTurns] = useState<number>(initialData?.memoryTurns || 60);
    const [boundWorldBookIds, setBoundWorldBookIds] = useState<string[]>(initialData?.boundWorldBookIds || []);
    const [firstMessage, setFirstMessage] = useState(initialData?.firstMessage || "");
    const [scenario, setScenario] = useState(initialData?.scenario || "");
    const [additionalScenarios, setAdditionalScenarios] = useState<string[]>(initialData?.additionalScenarios || []);
    const [imagePrompt, setImagePrompt] = useState(initialData?.imagePrompt || "");
    const [minimaxVoiceId, setMinimaxVoiceId] = useState(initialData?.minimaxVoiceId || "");
    const [activeTab, setActiveTab] = useState<"url" | "file">("file");
    const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
    
    const [isImportUnlocked, setIsImportUnlocked] = useState(false);
    const [showUnlockModal, setShowUnlockModal] = useState(false);
    const [importedRegexScripts, setImportedRegexScripts] = useState<any[]>(initialData?.regexScripts || []);

    useEffect(() => {
        const unlocked = dualLoadSync("feature_tavern_import_unlocked");
        if (unlocked === "true") setIsImportUnlocked(true);
    }, []);

    const toggleWorldBook = (id: string) => {
        setBoundWorldBookIds(prev => 
            prev.includes(id) ? prev.filter(bid => bid !== id) : [...prev, id]
        );
    };

    const toggleCategory = (categoryId: string, entryIds: string[]) => {
        const allSelected = entryIds.every(id => boundWorldBookIds.includes(id));
        if (allSelected) {
            setBoundWorldBookIds(prev => prev.filter(id => !entryIds.includes(id)));
        } else {
            setBoundWorldBookIds(prev => [...new Set([...prev, ...entryIds])]);
        }
    };

    const handleImportTavernCard = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const processCharData = (charData: any) => {
            console.log("Processing char data:", charData);
            try {
                if (charData.name) setName(charData.name);
                
                // Handle avatar from JSON card data
                const cardAvatar = charData.avatar || (charData.data && charData.data.avatar);
                if (cardAvatar && typeof cardAvatar === 'string') {
                    if (cardAvatar.startsWith('data:') || cardAvatar.startsWith('http')) {
                        compressImageUrl(cardAvatar, { maxWidth: 500, maxHeight: 500, quality: 0.7, maxSizeKB: 200 })
                            .then(compressed => { if (compressed) setAvatarUrl(compressed); });
                    }
                }

                let description = "";
                if (charData.description) description += charData.description + "\n\n";
                if (charData.personality) description += `[Personality]: ${charData.personality}\n\n`;
                if (charData.mes_example) description += `[Message Examples]:\n${charData.mes_example}`;
                
                setDesc(description.trim());

                if (charData.first_mes) setFirstMessage(charData.first_mes);
                if (charData.scenario) setScenario(charData.scenario);

                // Handle additional scenarios from alternate greetings only
                // (first_mes is already set as firstMessage — the opening chat bubble)
                const scenarios = new Set<string>();
                if (charData.alternate_greetings && Array.isArray(charData.alternate_greetings)) {
                    charData.alternate_greetings.forEach((g: string) => scenarios.add(g));
                }
                
                if (scenarios.size > 0) {
                    setAdditionalScenarios(Array.from(scenarios));
                }
                
                // Handle World Info / Lorebook
                const book = charData.character_book || charData.world_info;
                let foundBook = null;

                if (book && book.entries && Array.isArray(book.entries)) {
                    foundBook = book.entries;
                } else if (charData.data && (charData.data.character_book || charData.data.world_info)) {
                     const nestedBook = charData.data.character_book || charData.data.world_info;
                     if (nestedBook && nestedBook.entries) {
                         foundBook = nestedBook.entries;
                     }
                }

                if (foundBook) {
                    setTimeout(() => {
                        alert(`检测到内置世界书 (${foundBook.length} 条目)，保存时将自动导入。`);
                    }, 100);
                    (window as any).tempTavernBook = foundBook;
                }

                // Handle Regex Scripts from extensions
                const ext = charData.extensions || (charData.data && charData.data.extensions);
                let regexScripts: any[] = [];
                if (ext && ext.regex_scripts && Array.isArray(ext.regex_scripts)) {
                    regexScripts = ext.regex_scripts
                        .filter((s: any) => s && s.findRegex && !s.disabled)
                        .map((s: any) => ({
                            scriptName: s.scriptName || s.script_name || "未命名脚本",
                            findRegex: s.findRegex || s.find_regex || "",
                            replaceString: s.replaceString || s.replace_string || "",
                            trimStrings: s.trimStrings || s.trim_strings || [],
                            placement: s.placement || [1],
                            disabled: false,
                            substituteRegex: s.substituteRegex || s.substitute_regex || false,
                        }));
                }
                if (regexScripts.length > 0) {
                    setImportedRegexScripts(regexScripts);
                    setTimeout(() => {
                        alert(`检测到 ${regexScripts.length} 条正则脚本，已自动绑定。`);
                    }, foundBook ? 200 : 100);
                }
            } catch (err) {
                console.error("Error processing char data", err);
                alert("读取角色数据出错");
            }
        };

        const reader = new FileReader();
        
        if (file.type === "application/json") {
            reader.onload = (event) => {
                try {
                    const json = JSON.parse(event.target?.result as string);
                    const charData = json.data || json; 
                    processCharData(charData);
                } catch (err) {
                    console.error("JSON parse error", err);
                    alert("JSON 解析失败");
                }
            };
            reader.readAsText(file);
        } else if (file.type === "image/png") {
            reader.onload = (event) => {
                const result = event.target?.result as string;
                // Show raw avatar instantly for preview
                setAvatarUrl(result);
                // Then compress in background to prevent localStorage quota issues on mobile
                compressImageUrl(result, { maxWidth: 500, maxHeight: 500, quality: 0.7, maxSizeKB: 200 })
                    .then(compressed => { if (compressed) setAvatarUrl(compressed); })
                    .catch(() => { /* keep raw as fallback */ });

                const fileReader = new FileReader();
                fileReader.onload = (arrEvent) => {
                    try {
                        const buffer = arrEvent.target?.result as ArrayBuffer;
                        if (!buffer) return;
                        
                        const view = new DataView(buffer);
                        
                        // Check PNG signature
                        if (view.getUint32(0) !== 0x89504E47 || view.getUint32(4) !== 0x0D0A1A0A) {
                            console.error("Not a valid PNG file");
                            return;
                        }

                        let offset = 8;
                        const latin1Decoder = new TextDecoder("iso-8859-1");
                        let found = false;

                        while (offset < buffer.byteLength) {
                            // Safety check for chunk length reading
                            if (offset + 8 > buffer.byteLength) break;

                            const length = view.getUint32(offset);
                            // Safety check for chunk boundaries
                            if (offset + 12 + length > buffer.byteLength) break;

                            const type = latin1Decoder.decode(new Uint8Array(buffer, offset + 4, 4));
                            
                            if (type === "tEXt") {
                                const dataStart = offset + 8;
                                const data = new Uint8Array(buffer, dataStart, length);
                                
                                // Find null separator
                                let nullIndex = -1;
                                for (let i = 0; i < length; i++) {
                                    if (data[i] === 0) {
                                        nullIndex = i;
                                        break;
                                    }
                                }

                                if (nullIndex !== -1) {
                                    const keyword = latin1Decoder.decode(data.slice(0, nullIndex));
                                    if (keyword === "chara") {
                                        const text = new TextDecoder("utf-8").decode(data.slice(nullIndex + 1));
                                        try {
                                            // Optimized base64 decode
                                            const binStr = atob(text);
                                            const len = binStr.length;
                                            const bytes = new Uint8Array(len);
                                            for (let i = 0; i < len; i++) {
                                                bytes[i] = binStr.charCodeAt(i);
                                            }
                                            const decoded = new TextDecoder("utf-8").decode(bytes);
                                            const json = JSON.parse(decoded);
                                            const charData = json.data || json; 
                                            processCharData(charData);
                                            found = true;
                                            break; // Found it, stop scanning
                                        } catch (e) {
                                            console.error("Failed to decode chara chunk", e);
                                        }
                                    }
                                }
                            }

                            // Move to next chunk: Length(4) + Type(4) + Data(Length) + CRC(4)
                            offset += 12 + length;
                        }
                        
                        if (!found) {
                            console.log("No chara chunk found in PNG");
                        }
                    } catch (parseErr) {
                         console.error("PNG Parsing Error", parseErr);
                         alert("解析 PNG 卡片失败");
                    }
                };
                fileReader.readAsArrayBuffer(file);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const compressed = await compressImageFile(file, { maxWidth: 500, maxHeight: 500, quality: 0.7, maxSizeKB: 200 });
                setAvatarUrl(compressed);
            } catch (err) {
                console.error("Image compression failed", err);
            }
        }
        e.target.value = ""; // Reset for re-upload
    };

    const handleSave = () => {
        if (!name) {
            alert("请填写名字");
            return;
        }
        
        // Generate placeholder avatar if none set
        let finalAvatar = avatarUrl;
        if (!finalAvatar) {
            const canvas = document.createElement('canvas');
            canvas.width = 200; canvas.height = 200;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                // Generate a color from the name hash
                let hash = 0;
                for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
                const hue = Math.abs(hash) % 360;
                ctx.fillStyle = `hsl(${hue}, 55%, 55%)`;
                ctx.fillRect(0, 0, 200, 200);
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 80px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(name.charAt(0).toUpperCase(), 100, 105);
                finalAvatar = canvas.toDataURL('image/jpeg', 0.8);
            } else {
                // Fallback: simple SVG placeholder
                finalAvatar = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#999"/><text x="100" y="110" text-anchor="middle" fill="#fff" font-size="80" font-family="sans-serif">${name.charAt(0)}</text></svg>`)}`;
            }
            setAvatarUrl(finalAvatar);
        }
        
        // Check for imported tavern book
        let extraWorldBookEntries: any[] = [];
        if ((window as any).tempTavernBook) {
            extraWorldBookEntries = (window as any).tempTavernBook;
            delete (window as any).tempTavernBook;
        }

        onSave({
            name,
            remark,
            desc,
            avatar: finalAvatar,
            wechatId: isMask ? wechatId : undefined,
            city,
            region: isMask ? region : undefined,
            gender,
            language, // Include language
            memoryTurns: isMask ? undefined : memoryTurns,
            boundWorldBookIds: isMask ? undefined : boundWorldBookIds,
            firstMessage: isMask ? undefined : firstMessage,
            scenario: isMask ? undefined : scenario,
            additionalScenarios: isMask ? undefined : additionalScenarios,
            regexScripts: isMask ? undefined : (importedRegexScripts.length > 0 ? importedRegexScripts : undefined),
            imagePrompt: imagePrompt.trim() || undefined,
            minimaxVoiceId: isMask ? undefined : (minimaxVoiceId || undefined),
            extraWorldBookEntries // Pass this new field
        });
        if (!isMask) onBack(); 
    };

    const handleDelete = () => {
        if (confirm("确定要删除吗？此操作无法撤销。")) {
            onDelete && onDelete();
            if (isMask) onBack(); 
        }
    };

    return (
        <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="absolute inset-0 bg-[#f5f5f5] z-[80] flex flex-col"
        >
            <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                <button 
                    onClick={onBack}
                    className="p-2 -ml-2 rounded-full hover:bg-black/5 active:scale-95 transition-all text-[#1a1a1a]"
                >
                    <ChevronLeft size={28} />
                </button>
                <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>
                    {isMask ? "编辑面具" : (initialData ? "好友详情" : "添加朋友")}
                </span>
                <button 
                    onClick={handleSave}
                    className={cn(
                        "px-4 py-1.5 bg-black text-white rounded-full text-sm font-semibold active:scale-95 transition-transform",
                        isReadOnly && "opacity-50 pointer-events-none"
                    )}
                >
                    保存
                </button>
            </div>

            <div className={cn("flex-1 overflow-y-auto p-6 pb-24", isReadOnly && "pointer-events-none opacity-80")}>
                <div className="flex flex-col items-center mb-8">
                    <div className="w-24 h-24 rounded-2xl bg-gray-100 border-2 border-white shadow-sm overflow-hidden mb-4 relative group">
                        {avatarUrl ? (
                            <img src={avatarUrl} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-300">
                                <User size={40} />
                            </div>
                        )}
                        {!isReadOnly && (
                            <label className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                                <Camera className="text-white" size={24} />
                                {activeTab === "file" && (
                                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                                )}
                            </label>
                        )}
                    </div>
                    
                    {!isReadOnly && (
                    <div className="flex bg-gray-200/50 p-1 rounded-lg overflow-x-auto no-scrollbar">
                        <button 
                            onClick={() => setActiveTab("file")}
                            className={cn("px-4 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap", activeTab === "file" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                        >
                            本地上传
                        </button>
                        <button 
                             onClick={() => setActiveTab("url")}
                             className={cn("px-4 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap", activeTab === "url" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                        >
                            URL链接
                        </button>
                        {!isMask && (
                            <button 
                                onClick={() => {
                                    if (!isImportUnlocked) setShowUnlockModal(true);
                                }}
                                className="px-4 py-1.5 rounded-md text-xs font-medium transition-all text-purple-600 bg-purple-50 relative overflow-hidden whitespace-nowrap flex items-center gap-1"
                            >
                                {isImportUnlocked ? (
                                    <>
                                        <span>导入sillytavern卡</span>
                                        <input 
                                            type="file" 
                                            accept=".json,.png" 
                                            onChange={handleImportTavernCard}
                                            className="absolute inset-0 opacity-0 cursor-pointer"
                                        />
                                    </>
                                ) : (
                                    <>
                                        <Lock size={12} />
                                        <span>导入酒馆卡(锁定)</span>
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                    )}
                </div>

                <div className="space-y-4">
                    {activeTab === "url" && (
                         <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <LinkIcon size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">头像链接</span>
                            </div>
                            <input 
                                type="text"
                                value={avatarUrl}
                                onChange={(e) => setAvatarUrl(e.target.value)}
                                placeholder="https://..."
                                className="w-full text-[16px] placeholder-gray-300 outline-none bg-transparent font-medium"
                            />
                        </div>
                    )}

                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                        <div className="flex items-center gap-3 mb-2 text-gray-500">
                            <User size={16} />
                            <span className="text-xs font-medium uppercase tracking-wider">{isMask ? "面具昵称" : "昵称 / 名字"}</span>
                        </div>
                        <input 
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="输入名字"
                            className="w-full text-[16px] placeholder-gray-300 outline-none bg-transparent font-bold"
                        />
                    </div>
                    
                    {isMask && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <QrCode size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">微信号</span>
                            </div>
                            <input 
                                type="text"
                                value={wechatId}
                                onChange={(e) => setWechatId(e.target.value)}
                                placeholder="设置微信号"
                                className="w-full text-[16px] placeholder-gray-300 outline-none bg-transparent font-medium font-mono"
                            />

                            <div className="h-[1px] bg-gray-50 my-4" />

                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <MapPin size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">常驻城市</span>
                            </div>
                            <input 
                                type="text"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="例如: 上海"
                                className="w-full text-[16px] placeholder-gray-300 outline-none bg-transparent font-medium"
                            />

                            {isMask && (
                                <>
                                    <div className="h-[1px] bg-gray-50 my-4" />
                                    <div className="flex items-center gap-3 mb-2 text-gray-500">
                                        <Globe size={16} />
                                        <span className="text-xs font-medium uppercase tracking-wider">所在地区 (节假日/调休)</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {REGION_OPTIONS.map(opt => (
                                            <button
                                                key={opt.value || "none"}
                                                onClick={() => setRegion(opt.value)}
                                                className={`px-3 py-1.5 rounded-full text-sm transition-all ${
                                                    region === opt.value
                                                        ? "bg-black text-white"
                                                        : "bg-gray-100 text-gray-600"
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="text-xs text-gray-400 mt-1.5">开启时间感知后, 角色会知道你的节假日和调休安排</p>
                                </>
                            )}

                            <div className="h-[1px] bg-gray-50 my-4" />

                            <div className="flex items-center gap-3 mb-3 text-gray-500">
                                <User size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">性别 (影响AI称呼)</span>
                            </div>
                            <div className="flex gap-2">
                                {[
                                    { k: "male", l: "男 ♂" },
                                    { k: "female", l: "女 ♀" },
                                    { k: "other", l: "其他/保密" }
                                ].map((g) => (
                                    <button
                                        key={g.k}
                                        onClick={() => setGender(g.k)}
                                        className={cn(
                                            "px-4 py-2 rounded-xl text-sm font-bold transition-all border",
                                            gender === g.k 
                                                ? "bg-black text-white border-black shadow-md transform scale-105" 
                                                : "bg-gray-50 text-gray-500 border-transparent hover:bg-gray-100"
                                        )}
                                    >
                                        {g.l}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {!hideSystemSettings && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <User size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">常用语言 (Language)</span>
                            </div>
                            <div className="space-y-2">
                                <div className="relative">
                                    <select
                                        value={PREDEFINED_LANGUAGES.includes(language) ? language : "custom"}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val === "custom") {
                                                if (PREDEFINED_LANGUAGES.includes(language)) {
                                                    setLanguage("");
                                                }
                                            } else {
                                                setLanguage(val);
                                            }
                                        }}
                                        className="w-full appearance-none bg-gray-50 rounded-lg px-3 py-2 pr-8 text-[15px] outline-none border border-gray-100 font-medium"
                                    >
                                        {LANGUAGE_OPTIONS.map(opt => (
                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                        ))}
                                    </select>
                                    <ChevronDown size={16} className="absolute right-0 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                </div>

                                {!PREDEFINED_LANGUAGES.includes(language) && (
                                    <input 
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value)}
                                        placeholder="输入自定义语言..."
                                        className="w-full text-[15px] placeholder-gray-300 outline-none bg-gray-50 rounded-lg px-3 py-2 font-medium"
                                        autoFocus={!PREDEFINED_LANGUAGES.includes(language) && language === ""} 
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {!hideSystemSettings && !isMask && (
                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                        <div className="flex items-center gap-3 mb-2 text-gray-500">
                            <MessageCircle size={16} />
                            <span className="text-xs font-medium uppercase tracking-wider">第一句话 (First Message)</span>
                        </div>
                        <textarea 
                            value={firstMessage}
                            onChange={(e) => setFirstMessage(e.target.value)}
                            placeholder="角色的开场白..."
                            rows={3}
                            className="w-full text-[15px] placeholder-gray-300 outline-none bg-transparent resize-none leading-relaxed"
                        />
                    </div>
                    )}

                    {!hideSystemSettings && (
                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                        <div className="flex items-center gap-3 mb-2 text-gray-500">
                            <MessageCircle size={16} />
                            <span className="text-xs font-medium uppercase tracking-wider">{isMask ? "设定 / 简介" : "人设 / System Prompt"}</span>
                        </div>
                        <textarea 
                            value={desc}
                            onChange={(e) => setDesc(e.target.value)}
                            placeholder={isMask ? "这个面具的性格设定..." : "输入人设描述..."}
                            rows={6}
                            className="w-full text-[15px] placeholder-gray-300 outline-none bg-transparent resize-none leading-relaxed"
                        />
                    </div>
                    )}

                    {!isMask && !hideSystemSettings && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-3 text-gray-500">
                                    <FileText size={16} />
                                    <span className="text-xs font-medium uppercase tracking-wider">前情提要 / 场景 (可多选)</span>
                                </div>
                                <button 
                                    onClick={() => setAdditionalScenarios([...additionalScenarios, ""])}
                                    className="text-[10px] bg-black text-white px-2 py-1 rounded-md active:scale-95 transition-transform flex items-center gap-1"
                                >
                                    <Plus size={12} />
                                    添加场景
                                </button>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                                    <span className="text-[10px] font-bold text-gray-400 mb-1 block">默认场景 (Default)</span>
                                    <textarea 
                                        value={scenario}
                                        onChange={(e) => setScenario(e.target.value)}
                                        placeholder="默认的开场背景/前情提要..."
                                        rows={3}
                                        className="w-full text-[14px] bg-transparent outline-none resize-none placeholder-gray-300"
                                    />
                                </div>

                                {additionalScenarios.map((sc, idx) => (
                                    <div key={idx} className="bg-gray-50 p-3 rounded-xl border border-gray-100 relative group">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] font-bold text-gray-400">场景 {idx + 1}</span>
                                            <button 
                                                onClick={() => setAdditionalScenarios(prev => prev.filter((_, i) => i !== idx))}
                                                className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                        <textarea 
                                            value={sc}
                                            onChange={(e) => {
                                                const newScenarios = [...additionalScenarios];
                                                newScenarios[idx] = e.target.value;
                                                setAdditionalScenarios(newScenarios);
                                            }}
                                            placeholder={`场景选项 ${idx + 1}...`}
                                            rows={3}
                                            className="w-full text-[14px] bg-transparent outline-none resize-none placeholder-gray-300"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {!isMask && !hideSystemSettings && worldBookCategories.length > 0 && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-4 text-gray-500">
                                <Book size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">绑定世界书 (局部)</span>
                            </div>
                            
                            <div className="space-y-4">
                                {worldBookCategories.map(cat => {
                                    const catEntries = worldBookEntries.filter(e => e.categoryId === cat.id && !e.isGlobal);
                                    if (catEntries.length === 0) return null;
                                    
                                    const allIds = catEntries.map(e => e.id);
                                    const isAllSelected = allIds.every(id => boundWorldBookIds.includes(id));
                                    const selectedCount = allIds.filter(id => boundWorldBookIds.includes(id)).length;
                                    const isExpanded = expandedCategories.includes(cat.id);

                                    return (
                                        <div key={cat.id} className="bg-gray-50 rounded-xl p-3 border border-gray-100 transition-all">
                                            <div className="flex items-center justify-between mb-2">
                                                <div 
                                                    className="flex items-center gap-2 flex-1 cursor-pointer select-none"
                                                    onClick={() => setExpandedCategories(prev => 
                                                        prev.includes(cat.id) ? prev.filter(id => id !== cat.id) : [...prev, cat.id]
                                                    )}
                                                >
                                                    <span className="text-sm font-bold text-gray-800">{cat.name}</span>
                                                    <span className="text-[10px] text-gray-400 bg-white px-1.5 py-0.5 rounded border border-gray-100">
                                                        {selectedCount}/{catEntries.length}
                                                    </span>
                                                    <ChevronDown size={14} className={cn("text-gray-400 transition-transform duration-200", isExpanded && "rotate-180")} />
                                                </div>
                                                <button 
                                                    onClick={() => toggleCategory(cat.id, allIds)}
                                                    className={cn(
                                                        "text-[10px] font-bold px-2 py-1 rounded-md transition-colors",
                                                        isAllSelected ? "text-red-500 bg-red-50" : "text-blue-500 bg-blue-50"
                                                    )}
                                                >
                                                    {isAllSelected ? "全不选" : "全选"}
                                                </button>
                                            </div>
                                            
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div 
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: "auto", opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        className="overflow-hidden"
                                                    >
                                                        <div className="flex flex-wrap gap-2 pt-1 pb-1">
                                                            {catEntries.map(entry => {
                                                                const isSelected = boundWorldBookIds.includes(entry.id);
                                                                return (
                                                                    <button
                                                                        key={entry.id}
                                                                        onClick={() => toggleWorldBook(entry.id)}
                                                                        className={cn(
                                                                            "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all truncate max-w-full text-left flex items-center gap-1",
                                                                            isSelected 
                                                                                ? "bg-black text-white border-black shadow-sm" 
                                                                                : "bg-white text-gray-600 border-gray-200"
                                                                        )}
                                                                    >
                                                                        {isSelected && <Check size={10} strokeWidth={3} />}
                                                                        {entry.title}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    );
                                })}
                            </div>
                            
                            <p className="text-[10px] text-gray-400 mt-3 leading-relaxed">
                                选中世界书中的条目后，AI 将在此角色的对话中知晓这些特定的世界观设定、名词解释或背景故事。
                            </p>
                        </div>
                    )}

                    {/* NovelAI Image Prompt */}
                    {!hideSystemSettings && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <ImageIcon size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">{isMask ? "外貌特征 (NovelAI)" : "生图提示词 (NovelAI)"}</span>
                            </div>
                            <textarea 
                                value={imagePrompt}
                                onChange={(e) => setImagePrompt(e.target.value)}
                                placeholder={isMask ? "你的外貌标签，如：1girl, brown hair, casual clothes..." : "角色外貌标签，如：1girl, silver hair, blue eyes, school uniform, petite..."}
                                rows={3}
                                className="w-full text-[15px] placeholder-gray-300 outline-none bg-transparent resize-none leading-relaxed font-mono"
                            />
                            <p className="text-[10px] text-gray-400 mt-1">{isMask ? "AI 生图时，可作为你的外貌描述追加到提示词中" : "AI 回复 [IMAGE] 时，这些标签将作为角色外貌描述自动追加到生图提示词前面"}</p>
                        </div>
                    )}

                    {/* MiniMax Voice Selector */}
                    {!isMask && !hideSystemSettings && isMiniMaxTTSEnabled() && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center gap-3 mb-2 text-gray-500">
                                <Volume2 size={16} />
                                <span className="text-xs font-medium uppercase tracking-wider">MiniMax 专属音色</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 mb-2">
                                <button
                                    onClick={() => setMinimaxVoiceId("")}
                                    className={cn(
                                        "px-2.5 py-1.5 rounded-lg text-[12px] transition-all border",
                                        !minimaxVoiceId
                                            ? "bg-[#1a1a1a] text-white border-[#1a1a1a]"
                                            : "bg-[#fafafa] text-[#666] border-transparent hover:border-[#ddd]"
                                    )}
                                >
                                    默认
                                </button>
                                {MINIMAX_VOICE_PRESETS.map(v => (
                                    <button
                                        key={v.id}
                                        onClick={() => setMinimaxVoiceId(v.id)}
                                        className={cn(
                                            "px-2.5 py-1.5 rounded-lg text-[12px] transition-all border",
                                            minimaxVoiceId === v.id
                                                ? "bg-[#1a1a1a] text-white border-[#1a1a1a]"
                                                : "bg-[#fafafa] text-[#666] border-transparent hover:border-[#ddd]"
                                        )}
                                    >
                                        {v.gender === "female" ? "♀" : v.gender === "male" ? "♂" : ""} {v.name}
                                    </button>
                                ))}
                            </div>
                            {/* Custom Voice ID for this persona */}
                            <div className="pt-2 border-t border-gray-100 mt-2">
                                <div className="text-[10px] text-gray-400 mb-1">或填入自定义 voice_id：</div>
                                <input
                                    type="text"
                                    value={MINIMAX_VOICE_PRESETS.some(v => v.id === minimaxVoiceId) || !minimaxVoiceId ? "" : minimaxVoiceId}
                                    onChange={e => {
                                        const val = e.target.value.trim();
                                        setMinimaxVoiceId(val || "");
                                    }}
                                    placeholder="自定义 voice_id（克隆/调制音色）"
                                    className={cn(
                                        "w-full px-3 py-2 border rounded-xl text-[12px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a] font-mono",
                                        minimaxVoiceId && !MINIMAX_VOICE_PRESETS.some(v => v.id === minimaxVoiceId)
                                            ? "border-[#1a1a1a]" : ""
                                    )}
                                />
                            </div>
                            <p className="text-[10px] text-gray-400 mt-2">未选择则使用 MiniMax 全局默认音色</p>
                        </div>
                    )}

                    {/* Imported Regex Scripts Display */}
                    {!isMask && !hideSystemSettings && importedRegexScripts.length > 0 && (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-white/60">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-3 text-gray-500">
                                    <FileText size={16} />
                                    <span className="text-xs font-medium uppercase tracking-wider">正则脚本 ({importedRegexScripts.length})</span>
                                </div>
                                <button 
                                    onClick={() => {
                                        if (confirm("确定清除所有已导入的正则脚本？")) {
                                            setImportedRegexScripts([]);
                                        }
                                    }}
                                    className="text-[10px] text-red-400 hover:text-red-500"
                                >
                                    清除全部
                                </button>
                            </div>
                            <div className="space-y-2">
                                {importedRegexScripts.map((script: any, idx: number) => (
                                    <div key={idx} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[13px] font-medium text-gray-800 truncate">{script.scriptName || `脚本 ${idx + 1}`}</div>
                                            <div className="text-[10px] text-gray-400 font-mono truncate">/{script.findRegex}/</div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0 ml-2">
                                            <div className="flex gap-1">
                                                {script.placement?.includes(0) && <span className="text-[9px] bg-blue-50 text-blue-500 px-1.5 py-0.5 rounded">入</span>}
                                                {script.placement?.includes(1) && <span className="text-[9px] bg-green-50 text-green-500 px-1.5 py-0.5 rounded">出</span>}
                                            </div>
                                            <button 
                                                onClick={() => {
                                                    setImportedRegexScripts(prev => prev.map((s: any, i: number) => 
                                                        i === idx ? { ...s, disabled: !s.disabled } : s
                                                    ));
                                                }}
                                                className={cn(
                                                    "w-8 h-5 rounded-full transition-colors relative",
                                                    script.disabled ? "bg-gray-200" : "bg-green-500"
                                                )}
                                            >
                                                <div className={cn("w-4 h-4 bg-white rounded-full shadow-sm absolute top-0.5 transition-all", script.disabled ? "left-0.5" : "left-[14px]")} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <p className="text-[10px] text-gray-400 mt-2">
                                从 SillyTavern 角色卡导入的正则脚本，"入"=处理用户输入，"出"=处理 AI 输出
                            </p>
                        </div>
                    )}
                </div>

                {onDelete && (
                     <div className="mt-8">
                         <button 
                            onClick={handleDelete}
                            className="w-full h-12 bg-white text-red-500 rounded-2xl font-semibold text-[16px] shadow-sm border border-white active:bg-gray-50 transition-all flex items-center justify-center gap-2"
                         >
                             <Trash2 size={18} />
                             {isMask ? "删除此面具" : "删除联系人"}
                         </button>
                     </div>
                )}
            </div>

            {isMask && onSwitch && (
                <div className="absolute bottom-0 left-0 right-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))] bg-gradient-to-t from-white via-white/90 to-transparent z-20">
                    <button 
                        onClick={() => {
                            handleSave(); 
                            onSwitch(); 
                        }}
                        className="w-full h-12 bg-black text-white rounded-2xl font-bold text-[16px] shadow-lg shadow-black/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                    >
                        <Check size={20} />
                        保存并使用此身份
                    </button>
                </div>
            )}

            <AnimatePresence>
                {showUnlockModal && (
                    <UnlockModal onClose={() => setShowUnlockModal(false)} onUnlock={() => setIsImportUnlocked(true)} />
                )}
            </AnimatePresence>
        </motion.div>
    )
}
