import React, { useState, useMemo } from "react";
import { ChevronLeft, Plus, X, Upload, Smile, Download, FolderPlus, Folder, MoreHorizontal, Check, Edit2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Sticker } from "./types";

export const StickerManagerFixed: React.FC<{
    stickers: Sticker[];
    onAdd: (stickers: Sticker[]) => void;
    onDelete: (id: string) => void;
    onUpdate: (id: string, newDesc: string, newCategory?: string) => void;
    onClose: () => void;
    compressImage: (file: File) => Promise<string>;
}> = ({ stickers, onAdd, onDelete, onUpdate, onClose, compressImage }) => {
    const [isAdding, setIsAdding] = useState(false);
    const [addMode, setAddMode] = useState<"url" | "file" | "batch" | "batch_url">("file");
    
    // View State
    const [activeCategory, setActiveCategory] = useState<string>("all");
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

    // Edit State
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editDesc, setEditDesc] = useState("");
    const [editCategory, setEditCategory] = useState("");

    // Add Form State
    const [urlInput, setUrlInput] = useState("");
    const [descInput, setDescInput] = useState("");
    const [categoryInput, setCategoryInput] = useState("");
    const [batchUrlInput, setBatchUrlInput] = useState("");
    const [batchFiles, setBatchFiles] = useState<File[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);

    const categories = useMemo(() => {
        const cats = new Set<string>();
        stickers.forEach(s => cats.add(s.category || "默认"));
        return Array.from(cats).sort();
    }, [stickers]);

    const filteredStickers = useMemo(() => {
        if (activeCategory === "all") return stickers;
        return stickers.filter(s => (s.category || "默认") === activeCategory);
    }, [stickers, activeCategory]);

    const handleAddSingle = async () => {
        if (!descInput.trim()) {
            alert("请输入描述关键词");
            return;
        }

        let finalUrl = urlInput;
        if (addMode === "file") {
             if (!batchFiles[0]) {
                 alert("请选择图片");
                 return;
             }
             setIsProcessing(true);
             finalUrl = await compressImage(batchFiles[0]);
             setIsProcessing(false);
        }

        if (!finalUrl) {
            alert("请输入图片URL或上传图片");
            return;
        }

        onAdd([{
            id: Date.now().toString(),
            url: finalUrl,
            description: descInput,
            category: categoryInput || "默认"
        }]);
        setIsAdding(false);
        resetForm();
    };

    const handleBatchUpload = async () => {
        if (batchFiles.length === 0) return;
        
        setIsProcessing(true);
        const newStickers: Sticker[] = [];
        
        for (let i = 0; i < batchFiles.length; i++) {
            const file = batchFiles[i];
            const compressed = await compressImage(file);
            const desc = file.name.replace(/\.[^/.]+$/, "");
            
            newStickers.push({
                id: Date.now().toString() + i,
                url: compressed,
                description: desc,
                category: categoryInput || "默认"
            });
        }
        
        onAdd(newStickers);
        setIsProcessing(false);
        setIsAdding(false);
        resetForm();
    };

    const handleBatchUrlUpload = () => {
        if (!batchUrlInput.trim()) {
            alert("请输入URL");
            return;
        }

        setIsProcessing(true);
        const newStickers: Sticker[] = [];
        const lines = batchUrlInput.split(/[\n,]/);

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            let desc = "";
            let url = "";

            // Universal approach: extract URL from anywhere in the line
            // Matches https://, http://, and protocol-relative // URLs
            const urlMatch = line.match(/(https?:\/\/\S+)/i) || line.match(/(\/\/\S+\.\S+)/);
            if (urlMatch) {
                url = urlMatch[1];
                // Normalize protocol-relative URLs
                if (url.startsWith('//')) url = 'https:' + url;
                // Everything before the URL (minus trailing separators) is the description
                const beforeUrl = line.substring(0, line.indexOf(urlMatch[1]));
                desc = beforeUrl.replace(/[\s:：,，\-]+$/, '').trim();
                if (!desc) {
                    // URL-only line: extract name from URL filename
                    try {
                        const urlObj = new URL(url);
                        const pathSegments = urlObj.pathname.split('/');
                        let filename = pathSegments[pathSegments.length - 1];
                        if (!filename) filename = "表情";
                        // Remove extension
                        filename = filename.replace(/\.[^/.]+$/, "");
                        desc = decodeURIComponent(filename) || "表情";
                    } catch (e) {
                        desc = "表情";
                    }
                }
            } else {
                // No URL found — try "Description:URL" or "Description：URL" as last resort
                const colonMatch = line.match(/^(.+?)[：:](.+)$/);
                if (colonMatch) {
                    desc = colonMatch[1].trim();
                    url = colonMatch[2].trim();
                    // Normalize protocol-relative URLs from colon-split
                    if (url.startsWith('//')) url = 'https:' + url;
                }
            }
            
            if (desc && url) {
                newStickers.push({
                    id: Date.now().toString() + Math.random(),
                    url: url,
                    description: desc,
                    category: categoryInput || "默认"
                });
            }
        }

        if (newStickers.length === 0) {
            alert("未能解析出有效的表情，请确保格式为: 描述:URL");
            setIsProcessing(false);
            return;
        }

        onAdd(newStickers);
        setIsProcessing(false);
        setIsAdding(false);
        resetForm();
    };

    const resetForm = () => {
        setUrlInput("");
        setDescInput("");
        setCategoryInput("");
        setBatchUrlInput("");
        setBatchFiles([]);
    };

    const handleExport = () => {
        const stickersToExport = activeCategory === "all" ? stickers : filteredStickers;
        if (stickersToExport.length === 0) {
            alert("没有可导出的表情");
            return;
        }
        const dataStr = JSON.stringify(stickersToExport, null, 2);
        const blob = new Blob([dataStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `stickers_${activeCategory}_${new Date().toISOString().slice(0,10)}.json`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
    };

    const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target?.result as string;
                const imported = JSON.parse(content);
                if (Array.isArray(imported)) {
                    // Basic validation
                    const validStickers = imported.filter((s: any) => s.url && s.description);
                    const withNewIds = validStickers.map((s: any) => ({
                        ...s,
                        id: Date.now().toString() + Math.random(),
                        category: s.category || "导入"
                    }));
                    
                    onAdd(withNewIds);
                    alert(`成功导入 ${withNewIds.length} 个表情`);
                } else {
                    alert("文件格式错误");
                }
            } catch (err) {
                console.error(err);
                alert("导入失败: JSON解析错误");
            }
        };
        reader.readAsText(file);
    };

    const handleLongPress = (id: string) => {
        setSelectionMode(true);
        setSelectedIds(new Set([id]));
    };

    const handleToggleSelection = (id: string) => {
        setSelectedIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(id)) newSet.delete(id);
            else newSet.add(id);
            if (newSet.size === 0) setSelectionMode(false);
            return newSet;
        });
    };

    const handleSelectAll = () => {
        const allVisibleSelected = filteredStickers.length > 0 && filteredStickers.every(s => selectedIds.has(s.id));
        
        setSelectedIds(prev => {
            const newSet = new Set(prev);
            if (allVisibleSelected) {
                // Deselect all visible
                filteredStickers.forEach(s => newSet.delete(s.id));
            } else {
                // Select all visible
                filteredStickers.forEach(s => newSet.add(s.id));
            }
            return newSet;
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.size === 0) return;
        if (confirm(`确定要删除选中的 ${selectedIds.size} 个表情吗？`)) {
            selectedIds.forEach(id => onDelete(id));
            setSelectionMode(false);
            setSelectedIds(new Set());
        }
    };

    const handleCategoryRename = (oldName: string) => {
        const newName = prompt("请输入新的分类名称:", oldName);
        if (!newName || newName === oldName) return;

        // Find all stickers in this category and update them
        stickers.forEach(s => {
            if ((s.category || "默认") === oldName) {
                onUpdate(s.id, s.description, newName);
            }
        });
        
        if (activeCategory === oldName) {
            setActiveCategory(newName);
        }
    };

    return (
        <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            className="absolute inset-0 bg-[#f5f5f5] z-50 flex flex-col"
        >
             <div className="h-[60px] px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                {selectionMode ? (
                    <div className="flex w-full items-center justify-between">
                         <div className="flex items-center gap-3">
                             <button onClick={() => {
                                 setSelectionMode(false);
                                 setSelectedIds(new Set());
                             }} className="text-[#666] text-sm" style={{ fontWeight: 500 }}>取消</button>
                             <button onClick={handleSelectAll} className="text-[#1a1a1a] text-sm" style={{ fontWeight: 500 }}>
                                {(filteredStickers.length > 0 && filteredStickers.every(s => selectedIds.has(s.id))) ? "全不选" : "全选"}
                             </button>
                         </div>
                         <span className="font-bold text-[15px]">{selectedIds.size} 项</span>
                         <button 
                             onClick={handleBatchDelete}
                             className="text-red-500 font-medium text-sm disabled:opacity-50"
                             disabled={selectedIds.size === 0}
                         >
                             删除
                         </button>
                    </div>
                ) : (
                    <>
                    <button onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-gray-900">
                        <ChevronLeft size={28} />
                    </button>
                    <span className="font-bold text-[18px] text-gray-900">表情管理</span>
                    <div className="flex gap-2">
                         <button 
                            onClick={handleExport}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-full"
                            title="导出当前分类"
                        >
                            <Upload size={20} />
                        </button>
                        <label className="p-2 text-gray-600 hover:bg-gray-100 rounded-full cursor-pointer" title="导入表">
                            <Download size={20} />
                            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                        </label>
                        <button 
                            onClick={() => setIsAdding(true)} 
                            className="p-2 bg-black text-white rounded-lg active:scale-95 transition-transform ml-1"
                        >
                            <Plus size={20} />
                        </button>
                    </div>
                    </>
                )}
            </div>

            <div className="bg-white border-b border-gray-200">
                <div className="flex overflow-x-auto p-2 gap-2 custom-scrollbar">
                    <button
                        onClick={() => setActiveCategory("all")}
                        className={cn(
                            "px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors",
                            activeCategory === "all" ? "bg-black text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        )}
                    >
                        全部 ({stickers.length})
                    </button>
                    {categories.map(cat => (
                        <button
                            key={cat}
                            onClick={() => setActiveCategory(cat)}
                            className={cn(
                                "px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5",
                                activeCategory === cat ? "bg-black text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                            )}
                        >
                            <span>{cat}</span>
                            {activeCategory === cat && (
                                <div 
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleCategoryRename(cat);
                                    }}
                                    className="p-1 rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
                                >
                                    <Edit2 size={10} />
                                </div>
                            )}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
                {filteredStickers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-[60%] text-gray-400 gap-2">
                        <Smile size={48} className="opacity-20" />
                        <p className="text-sm">该分类下暂无表情</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-4 gap-4">
                        {filteredStickers.map(sticker => {
                            let longPressTimer: NodeJS.Timeout;

                            const onTouchStart = () => {
                                longPressTimer = setTimeout(() => {
                                    handleLongPress(sticker.id);
                                }, 500);
                            };

                            const onTouchEnd = () => {
                                clearTimeout(longPressTimer);
                            };

                            return (
                            <div 
                                key={sticker.id} 
                                className={cn(
                                    "aspect-square bg-white rounded-xl p-2 flex items-center justify-center relative group shadow-sm border transition-all",
                                    selectedIds.has(sticker.id) ? "border-black ring-2 ring-black/10 scale-95" : "border-gray-100"
                                )}
                                onTouchStart={onTouchStart}
                                onTouchEnd={onTouchEnd}
                                onMouseDown={() => {
                                    // For desktop testing
                                    longPressTimer = setTimeout(() => {
                                        handleLongPress(sticker.id);
                                    }, 500);
                                }}
                                onMouseUp={onTouchEnd}
                                onClick={(e) => {
                                    if (selectionMode) {
                                        e.stopPropagation();
                                        handleToggleSelection(sticker.id);
                                    }
                                }}
                            >
                                <img src={sticker.url?.startsWith('//') ? 'https:' + sticker.url : sticker.url} className="w-full h-full object-contain" />
                                
                                {selectionMode && (
                                    <div className="absolute top-1 right-1">
                                        <div className={cn(
                                            "w-5 h-5 rounded-full border-2 flex items-center justify-center",
                                            selectedIds.has(sticker.id) ? "bg-black border-black" : "bg-white border-gray-300"
                                        )}>
                                            {selectedIds.has(sticker.id) && <Check size={12} className="text-white" />}
                                        </div>
                                    </div>
                                )}
                                
                                {!selectionMode && (
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if(confirm("删除此表情?")) onDelete(sticker.id);
                                        }}
                                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm z-10"
                                    >
                                        <X size={12} />
                                    </button>
                                )}
                                
                                {editingId === sticker.id ? (
                                    <div className="absolute inset-0 bg-white/95 z-20 flex flex-col p-2 gap-1 rounded-xl">
                                        <input 
                                            value={editDesc}
                                            onChange={(e) => setEditDesc(e.target.value)}
                                            className="text-[10px] text-center bg-gray-50 border border-gray-200 rounded px-1 outline-none w-full"
                                            placeholder="描述"
                                        />
                                        <input 
                                            value={editCategory}
                                            onChange={(e) => setEditCategory(e.target.value)}
                                            className="text-[10px] text-center bg-gray-50 border border-gray-200 rounded px-1 outline-none w-full"
                                            placeholder="分类"
                                        />
                                        <div className="flex gap-1 mt-auto">
                                            <button 
                                                onClick={() => setEditingId(null)}
                                                className="flex-1 bg-gray-100 text-xs rounded py-1"
                                            >
                                                取消
                                            </button>
                                            <button 
                                                onClick={() => {
                                                    onUpdate(sticker.id, editDesc, editCategory);
                                                    setEditingId(null);
                                                }}
                                                className="flex-1 bg-black text-white text-xs rounded py-1"
                                            >
                                                保存
                                            </button>
                                        </div>
                                    </div>
                                ) : !selectionMode && (
                                    <div 
                                        className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] text-center p-0.5 truncate rounded-b-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-black/70 flex flex-col"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingId(sticker.id);
                                            setEditDesc(sticker.description);
                                            setEditCategory(sticker.category || "默认");
                                        }}
                                    >
                                        <span>{sticker.description}</span>
                                        <span className="text-[8px] opacity-70">{sticker.category}</span>
                                    </div>
                                )}
                            </div>
                        )})}
                    </div>
                )}
            </div>

            <AnimatePresence>
                {isAdding && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-6"
                        onClick={() => setIsAdding(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.9, y: 20 }}
                            className="bg-white w-full max-w-sm rounded-3xl overflow-hidden flex flex-col max-h-[90vh]"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                                <span className="font-bold text-lg">添加表情</span>
                                <button onClick={() => setIsAdding(false)}><X size={20} className="text-gray-400" /></button>
                            </div>
                            
                            <div className="flex p-2 bg-gray-50 m-4 mb-0 rounded-xl overflow-x-auto shrink-0">
                                <button 
                                    onClick={() => setAddMode("file")}
                                    className={cn("flex-shrink-0 px-3 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap", addMode === "file" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                                >
                                    单张上传
                                </button>
                                <button 
                                    onClick={() => setAddMode("url")}
                                    className={cn("flex-shrink-0 px-3 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap", addMode === "url" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                                >
                                    网络图片
                                </button>
                                <button 
                                    onClick={() => setAddMode("batch")}
                                    className={cn("flex-shrink-0 px-3 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap", addMode === "batch" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                                >
                                    批量导入
                                </button>
                                <button 
                                    onClick={() => setAddMode("batch_url")}
                                    className={cn("flex-shrink-0 px-3 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap", addMode === "batch_url" ? "bg-white shadow-sm text-black" : "text-gray-500")}
                                >
                                    批量URL
                                </button>
                            </div>

                            <div className="p-6 pt-4 space-y-4 overflow-y-auto">
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-gray-500 ml-1">分类</label>
                                    <div className="flex gap-2 flex-wrap mb-2">
                                        {categories.slice(0, 5).map(c => (
                                            <button 
                                                key={c}
                                                onClick={() => setCategoryInput(c)}
                                                className="text-[10px] px-2 py-1 bg-gray-100 rounded-full hover:bg-gray-200"
                                            >
                                                {c}
                                            </button>
                                        ))}
                                    </div>
                                    <input 
                                        value={categoryInput}
                                        onChange={e => setCategoryInput(e.target.value)}
                                        placeholder="输入分类名称 (默认)"
                                        className="w-full bg-gray-100 p-3 rounded-xl text-sm outline-none"
                                    />
                                </div>

                                {addMode === "url" && (
                                    <>
                                        <input 
                                            value={urlInput}
                                            onChange={e => setUrlInput(e.target.value)}
                                            placeholder="输入图片链接..."
                                            className="w-full bg-gray-100 p-3 rounded-xl text-sm outline-none"
                                        />
                                        <input 
                                            value={descInput}
                                            onChange={e => setDescInput(e.target.value)}
                                            placeholder="输入表情描述 (如: 委屈)"
                                            className="w-full bg-gray-100 p-3 rounded-xl text-sm outline-none"
                                        />
                                    </>
                                )}

                                {addMode === "file" && (
                                    <>
                                        <div 
                                            onClick={() => document.getElementById('single-sticker-upload')?.click()}
                                            className="w-full h-32 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center text-gray-400 hover:bg-gray-50 cursor-pointer"
                                        >
                                            {batchFiles[0] ? (
                                                <img src={URL.createObjectURL(batchFiles[0])} className="h-full object-contain" />
                                            ) : (
                                                <>
                                                    <Upload size={24} className="mb-2" />
                                                    <span className="text-xs">点击上传图片</span>
                                                </>
                                            )}
                                        </div>
                                        <input 
                                            id="single-sticker-upload"
                                            type="file" 
                                            className="hidden" 
                                            accept="image/*"
                                            onChange={(e) => e.target.files?.[0] && setBatchFiles([e.target.files[0]])}
                                        />
                                        <input 
                                            value={descInput}
                                            onChange={e => setDescInput(e.target.value)}
                                            placeholder="输入表情描述 (如: 开心)"
                                            className="w-full bg-gray-100 p-3 rounded-xl text-sm outline-none"
                                        />
                                    </>
                                )}

                                {addMode === "batch" && (
                                    <>
                                        <div 
                                            onClick={() => document.getElementById('batch-sticker-upload')?.click()}
                                            className="w-full h-32 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center text-gray-400 hover:bg-gray-50 cursor-pointer"
                                        >
                                            {batchFiles.length > 0 ? (
                                                <div className="text-center">
                                                    <span className="text-lg font-bold text-black">{batchFiles.length}</span>
                                                    <span className="text-xs block">张图片已选择</span>
                                                </div>
                                            ) : (
                                                <>
                                                    <Upload size={24} className="mb-2" />
                                                    <span className="text-xs">选择多张图片</span>
                                                </>
                                            )}
                                        </div>
                                        <input 
                                            id="batch-sticker-upload"
                                            type="file" 
                                            className="hidden" 
                                            accept="image/*"
                                            multiple
                                            onChange={(e) => e.target.files && setBatchFiles(Array.from(e.target.files))}
                                        />
                                        <p className="text-xs text-gray-400 text-center">
                                            文件名将自动作为表情描述
                                        </p>
                                    </>
                                )}

                                {addMode === "batch_url" && (
                                    <>
                                        <textarea
                                            value={batchUrlInput}
                                            onChange={e => setBatchUrlInput(e.target.value)}
                                            placeholder="格式: 描述:URL (支持换行或逗号分隔)&#10;例如:&#10;开心:https://...&#10;难过:https://..."
                                            rows={6}
                                            className="w-full bg-gray-100 p-3 rounded-xl text-sm outline-none resize-none leading-relaxed"
                                        />
                                        <p className="text-xs text-gray-400">
                                            每一行输入一个表情，格式为 "描述:链接"
                                        </p>
                                    </>
                                )}

                                <button 
                                    onClick={() => {
                                        if (addMode === "batch") handleBatchUpload();
                                        else if (addMode === "batch_url") handleBatchUrlUpload();
                                        else handleAddSingle();
                                    }}
                                    disabled={isProcessing}
                                    className="w-full py-3 bg-black text-white rounded-xl font-bold active:scale-95 transition-transform disabled:opacity-50"
                                >
                                    {isProcessing ? "处理中..." : "确认添加"}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};