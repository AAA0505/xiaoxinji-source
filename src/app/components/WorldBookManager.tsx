import React, { useState, useRef } from "react";
import { 
  ChevronLeft, 
  Plus, 
  Trash2, 
  Edit2, 
  Check, 
  X,
  Book,
  Folder,
  Globe,
  Lock,
  Search,
  ChevronDown,
  ChevronRight,
  Power,
  Upload,
  User
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { WorldBookCategory, WorldBookEntry, UserMask } from "./types";
import mammoth from "mammoth";

export const WorldBookManager: React.FC<{
    categories: WorldBookCategory[];
    entries: WorldBookEntry[];
    onAddCategory: (name: string) => void;
    onUpdateCategory: (id: string, name: string) => void;
    onDeleteCategory: (id: string) => void;
    onAddEntry: (entry: WorldBookEntry) => void;
    onUpdateEntry: (entry: WorldBookEntry) => void;
    onDeleteEntry: (id: string) => void;
    onBack: () => void;
    userMasks?: UserMask[];
    currentMaskId?: string;
}> = ({ 
    categories, 
    entries, 
    onAddCategory, 
    onUpdateCategory, 
    onDeleteCategory, 
    onAddEntry, 
    onUpdateEntry, 
    onDeleteEntry, 
    onBack,
    userMasks = [],
    currentMaskId = ""
}) => {
    const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
    const [searchQuery, setSearchQuery] = useState("");
    
    const [editingEntry, setEditingEntry] = useState<WorldBookEntry | null>(null);
    const [isCreatingEntry, setIsCreatingEntry] = useState(false);

    // Initial state for new entry
    const [newEntryData, setNewEntryData] = useState<{
        title: string;
        content: string;
        keys: string;
        categoryId: string;
        isGlobal: boolean;
        enabled: boolean;
        maskId: string;
    }>({
        title: "",
        content: "",
        keys: "",
        categoryId: categories[0]?.id || "",
        isGlobal: false,
        enabled: true,
        maskId: ""
    });

    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            let content = "";
            if (file.name.endsWith(".docx")) {
                const arrayBuffer = await file.arrayBuffer();
                const result = await mammoth.extractRawText({ arrayBuffer });
                content = result.value;
            } else if (file.name.endsWith(".txt")) {
                content = await file.text();
            } else {
                alert("不支持的文件格式，请上传 .docx 或 .txt");
                return;
            }

            // Auto fill title if empty
            const fileNameNoExt = file.name.replace(/\.[^/.]+$/, "");
            
            setNewEntryData(prev => ({
                ...prev,
                content: prev.content ? prev.content + "\n" + content : content,
                title: prev.title || fileNameNoExt
            }));
            
        } catch (err) {
            console.error("File read error", err);
            alert("文件读取失败");
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleSaveEntry = () => {
        if (!newEntryData.title || !newEntryData.content) {
            alert("请填写标题和内容");
            return;
        }

        const keysArray = newEntryData.keys.split(/[,，\s]+/).filter(k => k.trim());
        const saveMaskId = newEntryData.maskId || undefined; // convert "" to undefined for clean data

        if (editingEntry) {
            onUpdateEntry({
                ...editingEntry,
                title: newEntryData.title,
                content: newEntryData.content,
                keys: keysArray,
                categoryId: newEntryData.categoryId,
                isGlobal: newEntryData.isGlobal,
                enabled: newEntryData.enabled,
                maskId: saveMaskId
            });
        } else {
            onAddEntry({
                id: Date.now().toString(),
                title: newEntryData.title,
                content: newEntryData.content,
                keys: keysArray,
                categoryId: newEntryData.categoryId || (categories[0]?.id) || "default",
                isGlobal: newEntryData.isGlobal,
                enabled: newEntryData.enabled,
                maskId: saveMaskId
            });
        }
        
        setEditingEntry(null);
        setIsCreatingEntry(false);
        setNewEntryData({
            title: "",
            content: "",
            keys: "",
            categoryId: categories[0]?.id || "",
            isGlobal: false,
            enabled: true,
            maskId: ""
        });
    };

    const openEditEntry = (entry: WorldBookEntry) => {
        setEditingEntry(entry);
        setNewEntryData({
            title: entry.title,
            content: entry.content,
            keys: entry.keys.join(", "),
            categoryId: entry.categoryId,
            isGlobal: entry.isGlobal,
            enabled: entry.enabled !== false,
            maskId: entry.maskId || ""
        });
        setIsCreatingEntry(true);
    };

    const toggleEntryEnabled = (e: React.MouseEvent, entry: WorldBookEntry) => {
        e.stopPropagation();
        onUpdateEntry({
            ...entry,
            enabled: entry.enabled === false ? true : false
        });
    };

    // Group entries by category if "all" is selected, otherwise just show filtered list
    const filteredEntries = entries.filter(e => {
        const matchCategory = activeCategoryId === "all" || e.categoryId === activeCategoryId;
        const matchSearch = e.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                           e.keys.some(k => k.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchCategory && matchSearch;
    });

    return (
        <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            className="absolute inset-0 bg-[#f5f5f5] z-50 flex flex-col"
        >
             <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a]">
                    <ChevronLeft size={28} />
                </button>
                <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>世界书</span>
                <button 
                    onClick={() => {
                        const name = prompt("请输入新世界书名称");
                        if (name) onAddCategory(name);
                    }} 
                    className="p-2 -mr-2 text-[#1a1a1a]"
                >
                    <Plus size={24} />
                </button>
            </div>

            <div className="flex-1 flex overflow-hidden">
                {/* Sidebar - Categories (Books) */}
                <div className="w-[100px] md:w-[140px] bg-gray-100 border-r border-gray-200 overflow-y-auto flex flex-col items-center py-4 gap-2">
                    <button
                        onClick={() => setActiveCategoryId("all")}
                        className={cn(
                            "w-[85%] py-2 px-2 rounded-lg flex flex-col items-center justify-center gap-1 transition-all text-center",
                            activeCategoryId === "all" ? "bg-white text-black shadow-sm" : "text-gray-500 hover:bg-black/5"
                        )}
                    >
                        <Folder size={20} />
                        <span className="text-[10px] font-medium leading-tight">全部条目</span>
                    </button>
                    
                    <div className="w-[80%] h-px bg-gray-200 my-1" />

                    {categories.map(cat => (
                        <div key={cat.id} className="relative w-full flex justify-center group">
                             <button
                                onClick={() => setActiveCategoryId(cat.id)}
                                className={cn(
                                    "w-[85%] py-2 px-2 rounded-lg flex flex-col items-center justify-center gap-1 transition-all text-center relative",
                                    activeCategoryId === cat.id ? "bg-white text-black shadow-sm" : "text-gray-500 hover:bg-black/5"
                                )}
                            >
                                <Book size={20} />
                                <span className="text-[10px] font-medium leading-tight line-clamp-2 w-full">{cat.name}</span>
                                {activeCategoryId === cat.id && (
                                    <>
                                        <div 
                                            className="absolute top-0 left-0 p-1.5 text-gray-400 hover:text-blue-500 active:text-blue-600 transition-colors bg-white/90 rounded-br-lg shadow-sm z-10"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                const newName = prompt("修改世界书名称", cat.name);
                                                if (newName && newName.trim()) {
                                                    onUpdateCategory(cat.id, newName.trim());
                                                }
                                            }}
                                        >
                                            <Edit2 size={14} />
                                        </div>
                                        <div 
                                            className="absolute top-0 right-0 p-1.5 text-gray-400 hover:text-red-500 active:text-red-600 transition-colors bg-white/90 rounded-bl-lg shadow-sm z-10"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if(confirm(`删除世界书 "${cat.name}" 及其所有条目？`)) onDeleteCategory(cat.id);
                                            }}
                                        >
                                            <X size={14} />
                                        </div>
                                    </>
                                )}
                            </button>
                        </div>
                    ))}
                </div>

                {/* Main Content - Entries */}
                <div className="flex-1 overflow-y-auto p-4 bg-[#f5f5f5]">
                    <div className="mb-4 flex items-center justify-between">
                        <div className="font-bold text-lg text-gray-900">
                            {activeCategoryId === "all" ? "所有条目" : categories.find(c => c.id === activeCategoryId)?.name}
                        </div>
                        {activeCategoryId !== "all" && (
                            <button
                                onClick={() => {
                                    setEditingEntry(null);
                                    setNewEntryData({
                                        title: "",
                                        content: "",
                                        keys: "",
                                        categoryId: activeCategoryId,
                                        isGlobal: false,
                                        enabled: true,
                                        maskId: ""
                                    });
                                    setIsCreatingEntry(true);
                                }}
                                className="flex items-center gap-1 px-3 py-1.5 bg-black text-white rounded-full text-xs font-bold active:scale-95 transition-transform"
                            >
                                <Plus size={14} />
                                添加条目
                            </button>
                        )}
                    </div>

                    <div className="bg-white rounded-xl p-2 flex items-center gap-2 border border-gray-100 shadow-sm sticky top-0 z-10 mb-4">
                        <Search size={18} className="text-gray-400 ml-2" />
                        <input 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="搜索条目..."
                            className="flex-1 outline-none text-sm bg-transparent"
                        />
                    </div>

                    <div className="space-y-3 pb-20">
                        {filteredEntries.map(entry => (
                            <div 
                                key={entry.id}
                                onClick={() => openEditEntry(entry)}
                                className={cn(
                                    "bg-white rounded-xl p-4 border shadow-sm active:scale-[0.99] transition-all cursor-pointer relative overflow-hidden",
                                    entry.enabled === false ? "opacity-60 border-gray-100" : "border-gray-100"
                                )}
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex items-center gap-2">
                                        <h3 className={cn("font-bold text-[15px]", entry.enabled === false ? "text-gray-500 line-through" : "text-gray-900")}>
                                            {entry.title}
                                        </h3>
                                        {entry.isGlobal && (
                                            <span className="text-[9px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded font-bold">
                                                GLOBAL
                                            </span>
                                        )}
                                        {entry.maskId ? (
                                            <span className="text-[9px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                                                <User size={8} />
                                                {userMasks.find(m => m.id === entry.maskId)?.nickname || "未知面具"}
                                            </span>
                                        ) : (
                                            <span className="text-[9px] bg-green-50 text-green-600 px-1.5 py-0.5 rounded font-bold">
                                                共享
                                            </span>
                                        )}
                                    </div>
                                    <div 
                                        onClick={(e) => toggleEntryEnabled(e, entry)}
                                        className={cn(
                                            "w-10 h-6 rounded-full p-1 transition-colors relative",
                                            entry.enabled !== false ? "bg-[#07C160]" : "bg-gray-300"
                                        )}
                                    >
                                        <div className={cn(
                                            "w-4 h-4 bg-white rounded-full shadow-sm transition-transform",
                                            entry.enabled !== false ? "translate-x-4" : "translate-x-0"
                                        )} />
                                    </div>
                                </div>
                                
                                <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed mb-2 pr-2">
                                    {entry.content}
                                </p>
                                <div className="flex flex-wrap gap-1">
                                    {entry.keys.map((k, i) => (
                                        <span key={i} className="text-[10px] bg-gray-50 text-gray-400 px-1.5 py-0.5 rounded-md border border-gray-100">
                                            {k}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                        {filteredEntries.length === 0 && (
                            <div className="text-center text-gray-400 py-10 text-sm flex flex-col items-center gap-2">
                                <Book size={32} className="opacity-20" />
                                暂无条目 {activeCategoryId !== "all" && "- 点击上方按钮添加"}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Edit/Create Modal */}
            <AnimatePresence>
                {isCreatingEntry && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="absolute inset-0 z-50 bg-[#f5f5f5] flex flex-col"
                    >
                        <div className="h-14 px-4 flex items-center justify-between bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                            <button onClick={() => setIsCreatingEntry(false)} className="text-[16px] text-[#1a1a1a]">取消</button>
                            <span className="text-[17px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>{editingEntry ? "编辑条目" : "新建条目"}</span>
                            <button 
                                onClick={handleSaveEntry}
                                className="px-3 py-1 bg-[#07C160] text-white rounded-md text-sm font-bold active:opacity-90"
                            >
                                保存
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                             <div className="bg-white rounded-xl p-4 border border-gray-100">
                                <label className="text-xs text-gray-500 block mb-2">标题</label>
                                <input 
                                    value={newEntryData.title}
                                    onChange={(e) => setNewEntryData({...newEntryData, title: e.target.value})}
                                    className="w-full text-lg font-bold outline-none placeholder-gray-300"
                                    placeholder="例如：魔法系统"
                                />
                             </div>

                             <div className="bg-white rounded-xl p-4 border border-gray-100">
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs text-gray-500 block">触发关键词 (逗号分隔)</label>
                                    <span className="text-[10px] text-gray-400">当对话出现这些词时生效</span>
                                </div>
                                <input 
                                    value={newEntryData.keys}
                                    onChange={(e) => setNewEntryData({...newEntryData, keys: e.target.value})}
                                    className="w-full text-sm outline-none placeholder-gray-300 bg-gray-50 p-2 rounded-lg"
                                    placeholder="例如：魔法, 法力, 施法"
                                />
                             </div>

                             <div className="bg-white rounded-xl p-4 border border-gray-100 flex items-center justify-between">
                                 <div>
                                    <label className="text-sm font-medium text-gray-900 block">属性设置</label>
                                    <span className="text-xs text-gray-400">控制生效范围和开关</span>
                                 </div>
                                 <div className="flex flex-col gap-2 items-end">
                                     <div className="flex items-center gap-2">
                                         <span className="text-xs text-gray-500">启用</span>
                                         <button
                                            onClick={() => setNewEntryData({...newEntryData, enabled: !newEntryData.enabled})}
                                            className={cn(
                                                "w-10 h-6 rounded-full p-1 transition-colors relative",
                                                newEntryData.enabled ? "bg-[#07C160]" : "bg-gray-300"
                                            )}
                                        >
                                            <div className={cn("w-4 h-4 bg-white rounded-full shadow-sm transition-transform", newEntryData.enabled ? "translate-x-4" : "translate-x-0")} />
                                        </button>
                                     </div>
                                     <div className="flex bg-gray-100 p-1 rounded-lg">
                                         <button
                                            onClick={() => setNewEntryData({...newEntryData, isGlobal: true})}
                                            className={cn("px-3 py-1 rounded-md text-xs font-medium transition-all", newEntryData.isGlobal ? "bg-white shadow-sm text-purple-600" : "text-gray-500")}
                                         >
                                             全局
                                         </button>
                                         <button
                                            onClick={() => setNewEntryData({...newEntryData, isGlobal: false})}
                                            className={cn("px-3 py-1 rounded-md text-xs font-medium transition-all", !newEntryData.isGlobal ? "bg-white shadow-sm text-gray-900" : "text-gray-500")}
                                         >
                                             局部
                                         </button>
                                     </div>
                                 </div>
                             </div>

                             <div className="bg-white rounded-xl p-4 border border-gray-100">
                                <label className="text-xs text-gray-500 block mb-2">所属世界书</label>
                                <div className="flex flex-wrap gap-2">
                                    {categories.map(cat => (
                                        <button
                                            key={cat.id}
                                            onClick={() => setNewEntryData({...newEntryData, categoryId: cat.id})}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all",
                                                newEntryData.categoryId === cat.id 
                                                    ? "bg-black text-white border-black" 
                                                    : "bg-white text-gray-600 border-gray-200"
                                            )}
                                        >
                                            {cat.name}
                                        </button>
                                    ))}
                                </div>
                             </div>

                             {/* Mask selector - only show if userMasks are available */}
                             {userMasks.length > 0 && (
                                 <div className="bg-white rounded-xl p-4 border border-gray-100">
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs text-gray-500 block">适用面具</label>
                                        <span className="text-[10px] text-gray-400">空=所有面具共享</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            onClick={() => setNewEntryData({...newEntryData, maskId: ""})}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1",
                                                !newEntryData.maskId
                                                    ? "bg-green-500 text-white border-green-500"
                                                    : "bg-white text-gray-600 border-gray-200"
                                            )}
                                        >
                                            <Globe size={12} />
                                            共享（所有面具）
                                        </button>
                                        {userMasks.map(mask => (
                                            <button
                                                key={mask.id}
                                                onClick={() => setNewEntryData({...newEntryData, maskId: mask.id})}
                                                className={cn(
                                                    "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5",
                                                    newEntryData.maskId === mask.id
                                                        ? "bg-blue-500 text-white border-blue-500"
                                                        : "bg-white text-gray-600 border-gray-200"
                                                )}
                                            >
                                                {mask.avatar ? (
                                                    <img src={mask.avatar} className="w-4 h-4 rounded-full object-cover" alt="" />
                                                ) : (
                                                    <User size={12} />
                                                )}
                                                {mask.nickname}
                                                {mask.id === currentMaskId && (
                                                    <span className="text-[8px] opacity-75">(当前)</span>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                 </div>
                             )}

                             <div className="bg-white rounded-xl p-4 border border-gray-100 flex-1 min-h-[200px] flex flex-col">
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs text-gray-500 block">内容设定</label>
                                    <button 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="text-[10px] flex items-center gap-1 text-blue-500 bg-blue-50 px-2 py-0.5 rounded-md active:bg-blue-100 transition-colors"
                                    >
                                        <Upload size={12} />
                                        导入文件 (.docx/.txt)
                                    </button>
                                    <input 
                                        type="file" 
                                        ref={fileInputRef} 
                                        className="hidden" 
                                        accept=".txt,.docx" 
                                        onChange={handleFileUpload} 
                                    />
                                </div>
                                <textarea 
                                    value={newEntryData.content}
                                    onChange={(e) => setNewEntryData({...newEntryData, content: e.target.value})}
                                    className="w-full flex-1 min-h-[150px] outline-none placeholder-gray-300 resize-none text-sm leading-relaxed"
                                    placeholder="输入具体的设定内容..."
                                />
                             </div>

                             {editingEntry && (
                                 <button 
                                    onClick={() => {
                                        if (confirm("确定删除此条目吗？")) {
                                            onDeleteEntry(editingEntry.id);
                                            setIsCreatingEntry(false);
                                        }
                                    }}
                                    className="w-full py-3 text-red-500 bg-white rounded-xl font-medium text-sm border border-gray-100 flex items-center justify-center gap-2"
                                 >
                                     <Trash2 size={16} />
                                     删除条目
                                 </button>
                             )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};